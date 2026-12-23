import { createHmac } from 'node:crypto';
import { type Server, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { colaServidorParaPruebas, reiniciarColaServidor } from '../registroEventos.ts';
import { hashCodigo } from '../whatsapp.ts';

/**
 * El bot de punta a punta: aviso firmado de Meta, cuenta vinculada, guardado,
 * respuesta y «Deshacer». La base es un doble en memoria con la misma forma
 * encadenada del cliente de Supabase; Meta y Groq son un `fetch` de mentira.
 */

type Fila = Record<string, any>;

const estado = vi.hoisted(() => ({ cliente: null as unknown }));
vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: () => estado.cliente,
}));

const LLAVES: Record<string, string> = { whatsapp_vinculos: 'user_id', whatsapp_codigos: 'user_id' };
let tablas: Record<string, Fila[]>;
let caidas: string[];
let cupos: { permitido: boolean; usados: number };

const crearCliente = () => ({
  auth: {
    getUser: async (token: string) => token === 'sesion-ana'
      ? { data: { user: { id: ANA, email: 'ana@correo.com' } }, error: null }
      : { data: { user: null }, error: { message: 'malo' } },
    admin: { getUserById: async (id: string) => ({ data: { user: { email: id === ANA ? 'ana@correo.com' : 'beto@correo.com' } } }) },
  },
  rpc: async (nombre: string) => {
    if (nombre === 'devolver_cupo_plan') { cupos.usados -= 1; return { data: null, error: null }; }
    if (cupos.permitido) cupos.usados += 1;
    const cupo = { permitido: cupos.permitido, usados: cupos.usados, limite: 60, plan_codigo: 'normal', incluido: true };
    return { data: [cupo], error: null };
  },
  from: (tabla: string) => {
    const filtros: ((f: Fila) => boolean)[] = [];
    let modo: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
    let carga: any;
    let quizas = false;
    const resolver = () => {
      if (caidas.includes(tabla)) return { data: null, error: { message: 'fetch failed' } };
      const todas = (tablas[tabla] ??= []);
      const filas = todas.filter((f) => filtros.every((pasa) => pasa(f)));
      if (modo === 'insert') {
        const nuevas: Fila[] = Array.isArray(carga) ? carga : [carga];
        if (nuevas.some((n) => todas.some((f) => f.id === n.id))) return { data: null, error: { message: 'duplicate key value violates unique constraint' } };
        todas.push(...nuevas);
        return { data: null, error: null };
      }
      if (modo === 'upsert') {
        const llave = LLAVES[tabla]!;
        tablas[tabla] = [...todas.filter((f) => f[llave] !== carga[llave]), carga];
        return { data: null, error: null };
      }
      if (modo === 'update') for (const f of filas) Object.assign(f, carga);
      if (modo === 'delete') tablas[tabla] = todas.filter((f) => !filas.includes(f));
      return { data: quizas ? filas[0] ?? null : filas, error: null };
    };
    const consulta: any = {
      select: () => consulta,
      eq: (c: string, v: unknown) => { filtros.push((f) => f[c] === v); return consulta; },
      in: (c: string, vs: unknown[]) => { filtros.push((f) => vs.includes(f[c])); return consulta; },
      is: (c: string, v: unknown) => { filtros.push((f) => (f[c] ?? null) === v); return consulta; },
      order: () => consulta,
      limit: () => consulta,
      maybeSingle: () => { quizas = true; return consulta; },
      insert: (filas: unknown) => { modo = 'insert'; carga = filas; return consulta; },
      upsert: (fila: unknown) => { modo = 'upsert'; carga = fila; return consulta; },
      update: (cambios: unknown) => { modo = 'update'; carga = cambios; return consulta; },
      delete: () => { modo = 'delete'; return consulta; },
      then: (ok: any, ko: any) => Promise.resolve().then(resolver).then(ok, ko),
    };
    return consulta;
  },
});

const ANA = '11111111-1111-4111-8111-111111111111';
const BETO = '22222222-2222-4222-8222-222222222222';
const NEQUI = '33333333-3333-4333-8333-333333333333';
let servidor: Server;
let base = '';
/** Lo que el bot mandó a WhatsApp, sin los «escribiendo…». */
let enviados: Fila[];
let transcrito: string;
let siguiente = 0;

beforeAll(async () => {
  const { rutasWhatsapp } = await import('./whatsapp.ts');
  const app = express();
  app.use(express.json({ verify: (req, _res, buffer) => { (req as any).rawBody = Buffer.from(buffer); } }));
  app.use(rutasWhatsapp);
  servidor = app.listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  reiniciarColaServidor();
  return new Promise<void>((listo) => servidor.close(() => listo()));
});

beforeEach(async () => {
  (await import('./whatsapp.ts')).reiniciarFrenosWhatsapp();
  reiniciarColaServidor();
  for (const [clave, valor] of Object.entries({
    WHATSAPP_TOKEN: 'token-meta', WHATSAPP_PHONE_NUMBER_ID: '100', WHATSAPP_APP_SECRET: 'secreto',
    WHATSAPP_VERIFY_TOKEN: 'verificar', GROQ_API_KEY: 'groq',
  })) vi.stubEnv(clave, valor);
  tablas = {
    whatsapp_vinculos: [{ user_id: ANA, wa_usuario: 'CO.ana', conectado_en: '2026-12-01T00:00:00Z', usado_en: null }],
    whatsapp_codigos: [],
    cajitas: [{ id: NEQUI, user_id: ANA, nombre: 'Nequi', tipo: 'cuenta', archived_at: null }],
    categorias: [],
    transacciones: [],
  };
  caidas = [];
  cupos = { permitido: true, usados: 0 };
  enviados = [];
  transcrito = 'taxi doce mil';
  estado.cliente = crearCliente();
  vi.stubGlobal('fetch', async (url: string, opciones: RequestInit = {}) => {
    if (url.includes('groq.com')) return new Response(JSON.stringify({ text: transcrito }));
    if (url.endsWith('/100/messages')) {
      const cuerpo = JSON.parse(String(opciones.body));
      if (!cuerpo.status) enviados.push(cuerpo);
      return new Response('{}');
    }
    if (url.includes('/media-1')) return new Response(JSON.stringify({ url: 'https://lookaside.example/audio', mime_type: 'audio/ogg; codecs=opus', file_size: '4' }));
    if (url === 'https://lookaside.example/audio') return new Response(new Uint8Array([1, 2, 3, 4]));
    throw new Error(`fetch inesperado: ${url}`);
  });
});

const pedir = (metodo: string, ruta: string, cuerpo?: string, cabeceras: Record<string, string> = {}) =>
  new Promise<{ status: number; texto: string }>((listo, fallo) => {
    const peticion = request(`${base}${ruta}`, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(cuerpo) } : {}), ...cabeceras } }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (trozo) => { texto += trozo; });
      res.on('end', () => listo({ status: res.statusCode ?? 0, texto }));
    });
    peticion.on('error', fallo);
    peticion.end(cuerpo);
  });

const avisar = async (mensaje: Fila, { de = 'CO.ana', telefono = '573001234567' as string | null, secreto = 'secreto' } = {}) => {
  siguiente += 1;
  const cuerpo = JSON.stringify({ entry: [{ changes: [{ value: {
    metadata: { phone_number_id: '100' },
    contacts: [{ user_id: de }],
    messages: [{ id: `wamid.${siguiente}`, from_user_id: de, ...(telefono ? { from: telefono } : {}), ...mensaje }],
  } }] }] });
  const respuesta = await pedir('POST', '/api/whatsapp/webhook', cuerpo, { 'X-Hub-Signature-256': `sha256=${createHmac('sha256', secreto).update(cuerpo).digest('hex')}` });
  // El bot contesta 200 y procesa después; todo es de mentira, así que basta un instante.
  await new Promise((listo) => setTimeout(listo, 30));
  return respuesta;
};
const texto = (body: string) => ({ type: 'text', text: { body } });
const cuerpoDe = (enviado: Fila | undefined): string => enviado?.text?.body ?? enviado?.interactive?.body?.text ?? '';
const botonDe = (enviado: Fila | undefined): string => enviado?.interactive?.action.buttons[0].reply.id;

describe('webhook de WhatsApp', () => {
  it('Meta lo verifica solo con el token correcto', async () => {
    const reto = (token: string) => pedir('GET', `/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=123`);
    expect(await reto('verificar')).toEqual({ status: 200, texto: '123' });
    expect((await reto('otro')).status).toBe(403);
  });

  it('un aviso con firma falsa no se procesa', async () => {
    expect((await avisar(texto('almuerzo 18 mil'), { secreto: 'falso' })).status).toBe(401);
    expect(tablas.transacciones).toEqual([]);
    expect(enviados).toEqual([]);
  });

  it('sin configurar responde 503 en vez de tragarse los mensajes', async () => {
    vi.stubEnv('WHATSAPP_TOKEN', '');
    expect((await avisar(texto('almuerzo 18 mil'))).status).toBe(503);
  });
});

describe('anotar', () => {
  it('guarda el gasto en la cuenta vinculada y contesta con «Deshacer»', async () => {
    expect((await avisar(texto('almuerzo 18 mil con Nequi'))).status).toBe(200);
    expect(tablas.transacciones).toMatchObject([{ user_id: ANA, kind: 'gasto', amount_cop: 18000, category: 'comida', cuenta_id: NEQUI }]);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ to: '573001234567', type: 'interactive' });
    expect(cuerpoDe(enviados[0])).toContain('✅ Anotado en LukApp: Gasto de $18.000');
    expect(tablas.whatsapp_vinculos[0]!.usado_en).toEqual(expect.any(String));
    expect(colaServidorParaPruebas()).toContainEqual(expect.objectContaining({ accion: 'Registró un movimiento por WhatsApp', usuario_id: ANA }));
    // Lo que escribió la persona no queda en la Auditoría.
    expect(JSON.stringify(colaServidorParaPruebas())).not.toContain('almuerzo');
  });

  it('a quien oculta su número se le contesta por su id', async () => {
    await avisar(texto('almuerzo 18 mil'), { telefono: null });
    expect(enviados[0]).toMatchObject({ recipient: 'CO.ana' });
    expect(enviados[0]).not.toHaveProperty('to');
  });

  it('una entrega repetida de Meta no duplica ni contesta dos veces, tampoco tras un reinicio', async () => {
    await avisar({ ...texto('almuerzo 18 mil'), id: 'wamid.igual' });
    await avisar({ ...texto('almuerzo 18 mil'), id: 'wamid.igual' });
    (await import('./whatsapp.ts')).reiniciarFrenosWhatsapp();
    await avisar({ ...texto('almuerzo 18 mil'), id: 'wamid.igual' });
    expect(tablas.transacciones).toHaveLength(1);
    expect(enviados).toHaveLength(1);
  });

  it('«Deshacer» borra lo de ese mensaje, y solo a quien lo anotó', async () => {
    await avisar(texto('almuerzo 15 mil y taxi 8 mil'));
    await avisar(texto('café 5 mil'));
    expect(tablas.transacciones).toHaveLength(3);
    const boton = { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: botonDe(enviados[0]) } } };

    tablas.whatsapp_vinculos.push({ user_id: BETO, wa_usuario: 'CO.beto' });
    await avisar(boton, { de: 'CO.beto' });
    expect(tablas.transacciones).toHaveLength(3);

    await avisar(boton);
    expect(tablas.transacciones).toMatchObject([{ amount_cop: 5000 }]);
    expect(cuerpoDe(enviados.at(-1))).toContain('borré los 2 movimientos');
    await avisar(boton);
    expect(cuerpoDe(enviados.at(-1))).toContain('ya no estaba');
  });

  it('si Supabase falla lo dice, y queda en la Auditoría', async () => {
    caidas = ['cajitas'];
    await avisar(texto('almuerzo 18 mil con Nequi'));
    expect(tablas.transacciones).toEqual([]);
    expect(cuerpoDe(enviados[0])).toContain('No pude anotarlo');
    expect(colaServidorParaPruebas()).toContainEqual(expect.objectContaining({ tipo: 'error', usuario_id: ANA }));
  });
});

describe('notas de voz', () => {
  const audio = { type: 'audio', audio: { id: 'media-1' } };

  it('transcribe, anota y enseña lo que oyó', async () => {
    await avisar(audio);
    expect(tablas.transacciones).toMatchObject([{ amount_cop: 12000, category: 'transporte' }]);
    expect(cuerpoDe(enviados[0])).toMatch(/^🎙️ «taxi doce mil»\n✅/);
    expect(cupos.usados).toBe(1);
  });

  it('si no se entendió devuelve el cupo', async () => {
    transcrito = '';
    await avisar(audio);
    expect(cuerpoDe(enviados[0])).toContain('No pude entender');
    expect(cupos.usados).toBe(0);
  });

  it('sin cupo invita a escribirlo', async () => {
    cupos.permitido = false;
    await avisar(audio);
    expect(tablas.transacciones).toEqual([]);
    expect(cuerpoDe(enviados[0])).toContain('Escríbemelo');
  });
});

describe('conectar', () => {
  const codigo = (user_id: string, minutos: number) => {
    tablas.whatsapp_codigos.push({ user_id, hash: hashCodigo('K7M2-Q9XD'), vence_en: new Date(Date.now() + minutos * 60_000).toISOString() });
  };

  it('a un desconocido le explica cómo conectarse, una sola vez', async () => {
    await avisar(texto('almuerzo 18 mil'), { de: 'CO.nadie' });
    await avisar(texto('taxi 8 mil'), { de: 'CO.nadie' });
    expect(tablas.transacciones).toEqual([]);
    expect(enviados).toHaveLength(1);
    expect(cuerpoDe(enviados[0])).toContain('conecta tu cuenta');
  });

  it('el código vincula ese WhatsApp, dice a qué cuenta y sirve una sola vez', async () => {
    codigo(BETO, 10);
    await avisar(texto('Conectar LukApp K7M2-Q9XD'), { de: 'CO.beto' });
    expect(cuerpoDe(enviados[0])).toContain('be***@correo.com');
    expect(tablas.whatsapp_vinculos).toContainEqual(expect.objectContaining({ user_id: BETO, wa_usuario: 'CO.beto' }));
    await avisar(texto('Conectar LukApp K7M2-Q9XD'), { de: 'CO.otro' });
    expect(cuerpoDe(enviados[1])).toContain('ya venció o ya se usó');
    expect(tablas.whatsapp_vinculos).toHaveLength(2);
  });

  it('un código vencido no conecta', async () => {
    codigo(BETO, -1);
    await avisar(texto('Conectar LukApp K7M2-Q9XD'), { de: 'CO.beto' });
    expect(cuerpoDe(enviados[0])).toContain('ya venció');
    expect(tablas.whatsapp_vinculos).toHaveLength(1);
  });

  it('un WhatsApp que cambia de cuenta deja de anotar en la anterior', async () => {
    codigo(BETO, 10);
    await avisar(texto('Conectar LukApp K7M2-Q9XD'));
    await avisar(texto('almuerzo 18 mil'));
    expect(tablas.whatsapp_vinculos).toMatchObject([{ user_id: BETO, wa_usuario: 'CO.ana' }]);
    expect(tablas.transacciones).toMatchObject([{ user_id: BETO }]);
  });

  it('frena a quien prueba códigos al azar', async () => {
    for (let i = 0; i < 8; i += 1) await avisar(texto('Conectar LukApp AAAA-AAAA'), { de: 'CO.malo' });
    expect(enviados).toHaveLength(5);
  });

  it('«desconectar» suelta la cuenta desde el chat', async () => {
    await avisar(texto('Desconectar'));
    expect(tablas.whatsapp_vinculos).toEqual([]);
    expect(cuerpoDe(enviados[0])).toContain('desconecté este WhatsApp');
  });
});

describe('rutas de la app', () => {
  const sesion = { Authorization: 'Bearer sesion-ana' };

  it('exigen una sesión válida', async () => {
    expect((await pedir('GET', '/api/whatsapp/vinculo')).status).toBe(401);
    expect((await pedir('POST', '/api/whatsapp/codigo', undefined, { Authorization: 'Bearer falso' })).status).toBe(401);
    expect((await pedir('POST', '/api/whatsapp/desconectar')).status).toBe(401);
    expect(tablas.whatsapp_vinculos).toHaveLength(1);
  });

  it('el código que entrega la app es el que después conecta; la base solo guarda su huella', async () => {
    const { codigo } = JSON.parse((await pedir('POST', '/api/whatsapp/codigo', undefined, sesion)).texto);
    expect(tablas.whatsapp_codigos).toMatchObject([{ user_id: ANA, hash: hashCodigo(codigo) }]);
    expect(JSON.stringify(tablas.whatsapp_codigos)).not.toContain(codigo);
    await avisar(texto(`Conectar LukApp ${codigo}`), { de: 'CO.nuevo' });
    expect(tablas.whatsapp_vinculos).toMatchObject([{ user_id: ANA, wa_usuario: 'CO.nuevo' }]);
  });

  it('consulta y suelta el vínculo sin revelar el id de WhatsApp', async () => {
    const { vinculo } = JSON.parse((await pedir('GET', '/api/whatsapp/vinculo', undefined, sesion)).texto);
    expect(vinculo).toBeTruthy();
    expect((await pedir('POST', '/api/whatsapp/desconectar', undefined, sesion)).status).toBe(200);
    expect(JSON.parse((await pedir('GET', '/api/whatsapp/vinculo', undefined, sesion)).texto)).toEqual({ vinculo: null });
  });
});
