import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { type Server, request } from 'node:http';
import { LARGO_LLAVE, generarLlave, hashLlave } from '../atajos.ts';
import { colaServidorParaPruebas, middlewareRegistroEventos, reiniciarColaServidor } from '../registroEventos.ts';

/**
 * La ruta que llama el iPhone, de punta a punta: llave, lectura del aviso,
 * categoría, cuenta, guardado y la frase que el Atajo enseña. La base es un
 * doble en memoria con la misma forma encadenada del cliente de Supabase.
 */

type Fila = Record<string, unknown>;
type Tablas = Record<string, Fila[]>;

const estado = vi.hoisted(() => ({ cliente: null as unknown }));

vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: () => estado.cliente,
}));

const crearCliente = (tablas: Tablas, caidas: readonly string[] = []) => ({
  from: (tabla: string) => {
    let filas = [...(tablas[tabla] ?? [])];
    let modo: 'select' | 'insert' | 'update' = 'select';
    let unica: false | 'una' | 'quizas' = false;
    let carga: Fila = {};
    const resolver = () => {
      if (caidas.includes(tabla)) return { data: null, error: { message: 'fetch failed' } };
      if (modo === 'insert') {
        const lista = (tablas[tabla] ??= []);
        if (lista.some((f) => f.id === carga.id)) return { error: { message: 'duplicate key value violates unique constraint' } };
        lista.push({ created_at: new Date().toISOString(), ...carga });
        return { error: null };
      }
      if (modo === 'update') {
        for (const f of filas) Object.assign(f, carga);
        return { error: null };
      }
      if (unica === 'quizas' && filas.length === 0) return { data: null, error: null };
      if (unica) return filas.length === 1 ? { data: filas[0], error: null } : { data: null, error: { message: 'sin filas' } };
      return { data: filas, error: null };
    };
    const consulta = {
      select: () => consulta,
      eq: (c: string, v: unknown) => { filas = filas.filter((f) => f[c] === v); return consulta; },
      in: (c: string, vs: unknown[]) => { filas = filas.filter((f) => vs.includes(f[c])); return consulta; },
      is: (c: string, v: unknown) => { filas = filas.filter((f) => (f[c] ?? null) === v); return consulta; },
      neq: (c: string, v: unknown) => { filas = filas.filter((f) => f[c] !== v); return consulta; },
      gte: (c: string, v: string) => { filas = filas.filter((f) => typeof f[c] === 'string' && (f[c] as string) >= v); return consulta; },
      order: () => consulta,
      limit: (n: number) => { filas = filas.slice(0, n); return consulta; },
      single: () => { unica = 'una'; return consulta; },
      maybeSingle: () => { unica = 'quizas'; return consulta; },
      insert: (fila: Fila) => { modo = 'insert'; carga = fila; return consulta; },
      update: (cambios: Fila) => { modo = 'update'; carga = cambios; return consulta; },
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(resolver()).then(ok, ko),
    };
    return consulta;
  },
});

const LLAVE = 'atj_llave-de-prueba';
const USUARIO = '11111111-1111-4111-8111-111111111111';
const BANCO = '22222222-2222-4222-8222-222222222222';
const VISA = '33333333-3333-4333-8333-333333333333';
let tablas: Tablas;
let servidor: Server;
let base = '';

beforeAll(async () => {
  const { rutasCuenta } = await import('./cuenta.ts');
  const app = express();
  app.use(middlewareRegistroEventos('9.9.9'));
  app.use(express.json());
  app.use(rutasCuenta);
  servidor = app.listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  reiniciarColaServidor();
  return new Promise<void>((listo) => servidor.close(() => listo()));
});

beforeEach(() => {
  reiniciarColaServidor();
  tablas = {
    llaves_atajo: [
      { hash: hashLlave(LLAVE), user_id: USUARIO, revocada_en: null },
      { hash: hashLlave('atj_revocada'), user_id: USUARIO, revocada_en: '2026-11-01T00:00:00Z' },
    ],
    cajitas: [
      { id: BANCO, user_id: USUARIO, nombre: 'Bancolombia Ahorros', tipo: 'cuenta', clase_cuenta: 'banco', archived_at: null },
      { id: VISA, user_id: USUARIO, nombre: 'Visa Bancolombia', tipo: 'tarjeta', clase_cuenta: null, archived_at: null },
    ],
    categorias: [{ id: 'cat-mascotas', user_id: USUARIO, nombre: 'Mascotas', archived_at: null }],
    transacciones: [
      { id: 'viejo', user_id: USUARIO, description: 'EXITO CALLE 80', category: 'cat-mascotas', kind: 'gasto', raw_transcript: 'EXITO CALLE 80' },
    ],
  };
  estado.cliente = crearCliente(tablas);
});

const enviar = (cuerpo: unknown, llave: string | null = LLAVE) =>
  new Promise<{ status: number; json: Record<string, any> }>((listo, fallo) => {
    const datos = JSON.stringify(cuerpo);
    const peticion = request(`${base}/api/atajo/movimiento`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(datos), ...(llave ? { 'x-api-key': llave } : {}) },
    }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (trozo) => { texto += trozo; });
      res.on('end', () => listo({ status: res.statusCode ?? 0, json: JSON.parse(texto) }));
    });
    peticion.on('error', fallo);
    peticion.end(datos);
  });

const guardados = () => tablas.transacciones.filter((t) => t.id !== 'viejo');

/** El registro de Auditoría se escribe en `finish`, un instante después de que llega la respuesta. */
const esperar = () => new Promise((listo) => setTimeout(listo, 20));

describe('POST /api/atajo/movimiento', () => {
  it('sin llave o con una revocada responde 401 con un mensaje para la notificación', async () => {
    const sin = await enviar({ monto: 1000, comercio: 'X' }, null);
    expect(sin.status).toBe(401);
    expect(sin.json.mensaje).toMatch(/^⚠️ LukApp no anotó el movimiento: Falta la llave/);

    const revocada = await enviar({ monto: 1000, comercio: 'X' }, 'atj_revocada');
    expect(revocada.status).toBe(401);
    expect(revocada.json.success).toBe(false);
    expect(revocada.json.estado).toBe('error');
  });

  it('a Auditoría le dice de quién era la llave revocada y por qué falló, sin contárselo al teléfono', async () => {
    const revocada = await enviar({ monto: 1000, comercio: 'X' }, 'atj_revocada');
    expect(revocada.json.error).toBe('Llave inválida o revocada. Crea una nueva en LukApp → Ajustes → Atajos');
    expect(JSON.stringify(revocada.json)).not.toContain('2026-10-31');
    await esperar();

    const [fila] = colaServidorParaPruebas();
    expect(fila).toMatchObject({ tipo: 'error', estado: 401, usuario_id: USUARIO });
    // 2026-11-01 00:00 UTC todavía es 31 de octubre en Colombia.
    expect(fila!.detalle).toBe(
      'Llave inválida o revocada. Crea una nueva en LukApp → Ajustes → Atajos\n'
      + 'La llave ···cada se revocó el 2026-10-31 y un atajo la sigue usando.',
    );
    // La huella para que Ajustes → Atajos avise que un atajo quedó con la llave vieja.
    expect(tablas.llaves_atajo![1]!.usada_en).toEqual(expect.any(String));
  });

  it('una llave que no existe queda en Auditoría sin dueño, con la pista de qué pasó', async () => {
    expect(LARGO_LLAVE).toBe(generarLlave().length);
    await enviar({ monto: 1000, comercio: 'X' }, 'atj_cortada');
    await enviar({ monto: 1000, comercio: 'X' }, `atj_${'x'.repeat(LARGO_LLAVE - 4)}`);
    await enviar({ monto: 1000, comercio: 'X' }, 'clave-del-banco');
    await esperar();

    const filas = colaServidorParaPruebas();
    expect(filas.map((f) => [f.estado, f.usuario_id])).toEqual([[401, null], [401, null], [401, null]]);
    expect(filas[0]!.detalle).toContain('La llave ···tada llegó incompleta o con algo de más: 11 caracteres en vez de 47.');
    expect(filas[1]!.detalle).toContain('La llave ···xxxx no existe: se borró con su cuenta o nunca se creó.');
    // Lo que no parece una llave pudo ser una contraseña: no se guarda ni un pedazo.
    expect(filas[2]!.detalle).toContain('Lo que llegó no es una llave de LukApp (15 caracteres, no empieza por atj_).');
    expect(filas[2]!.detalle).not.toContain('anco');
  });

  it('si Supabase no responde al validar la llave, pide reintentar en vez de mandar a crear otra', async () => {
    estado.cliente = crearCliente(tablas, ['llaves_atajo']);
    const r = await enviar({ monto: 1000, comercio: 'X' });
    expect(r.status).toBe(503);
    expect(r.json.mensaje).toBe('⚠️ LukApp no anotó el movimiento: No pude revisar tu llave en este momento. Vuelve a intentarlo en un minuto');
    expect(guardados()).toHaveLength(0);
    await esperar();
    expect(colaServidorParaPruebas()[0]!.detalle).toContain('Supabase no respondió al validar la llave: fetch failed');
  });

  it('lo que anota un atajo queda en Auditoría a nombre del dueño de la llave', async () => {
    const r = await enviar({ precio: '32.500', lugar: 'Crepes & Waffles', categoria: '🍔 Comida', tipo: 'Gasto' });
    expect(r.status).toBe(201);
    await esperar();
    expect(colaServidorParaPruebas()).toEqual([
      expect.objectContaining({ tipo: 'actividad', accion: 'Registró un movimiento desde un atajo', usuario_id: USUARIO }),
    ]);
  });

  it('guarda lo que pide el atajo manual: precio, lugar y categoría elegida', async () => {
    const r = await enviar({ precio: '32.500', lugar: 'Crepes & Waffles', categoria: '🍔 Comida', tipo: 'Gasto' });
    expect(r.status).toBe(201);
    expect(r.json.mensaje).toBe('✅ Anotado en LukApp: Gasto de $32.500 en Crepes & Waffles · 🍔 Comida');
    expect(r.json.estado).toBe('anotado');
    expect(guardados()).toEqual([expect.objectContaining({ user_id: USUARIO, kind: 'gasto', amount_cop: 32500, category: 'comida', description: 'Crepes & Waffles', cuenta_id: null })]);
  });

  it('elegir la categoría «💰 Ingreso» registra un ingreso', async () => {
    const r = await enviar({ monto: '150000', lugar: 'Mamá', categoria: '💰 Ingreso' });
    expect(r.status).toBe(201);
    expect(guardados()[0]).toMatchObject({ kind: 'ingreso', category: 'ingreso' });
    expect(r.json.mensaje).toBe('✅ Anotado en LukApp: Ingreso de $150.000 de Mamá · 💰 Ingreso');
  });

  it('acepta una categoría propia por su nombre', async () => {
    const r = await enviar({ monto: 50000, comercio: 'Veterinaria', categoria: 'mascotas' });
    expect(r.status).toBe(201);
    expect(guardados()[0]).toMatchObject({ category: 'cat-mascotas' });
    expect(r.json.mensaje).toContain('· Mascotas');
  });

  it('lee el SMS de Bancolombia, lo asocia a la tarjeta y usa la categoría de tu historial', async () => {
    const sms = 'Bancolombia: Compraste $45.000,00 en EXITO CALLE 80 con tu T.Cred *4321, el 03/12/2026 a las 16:25.';
    const r = await enviar({ origen: 'bancolombia', mensaje: sms });
    expect(r.status).toBe(201);
    expect(guardados()).toEqual([expect.objectContaining({ amount_cop: 45000, description: 'EXITO CALLE 80', category: 'cat-mascotas', cuenta_id: VISA, occurred_on: '2026-12-03' })]);
    expect(r.json.mensaje).toBe('✅ Anotado en LukApp: Gasto de $45.000 en EXITO CALLE 80 · Mascotas · Visa Bancolombia');
    // El texto completo del SMS nunca llega a la fila.
    expect(JSON.stringify(guardados()[0])).not.toContain('4321');

    const otraVez = await enviar({ origen: 'bancolombia', mensaje: sms });
    expect(otraVez.status).toBe(200);
    expect(otraVez.json.repetido).toBe(true);
    expect(otraVez.json.estado).toBe('repetido');
    expect(otraVez.json.mensaje).toMatch(/^ℹ️ Ya estaba en LukApp/);
    expect(guardados()).toHaveLength(1);
  });

  it('un movimiento sin monto legible pide los datos a mano en vez de guardar basura', async () => {
    const r = await enviar({ origen: 'bancolombia', mensaje: 'Bancolombia: Compraste en EXITO con tu T.Deb *1234.' });
    expect(r.status).toBe(400);
    expect(r.json.pedir_datos).toBe(true);
    expect(r.json.estado).toBe('pedir_datos');
    expect(guardados()).toHaveLength(0);
  });

  it('un código o una promoción se ignora sin mensaje, para que el atajo no notifique', async () => {
    for (const mensaje of ['Bancolombia: Tu clave dinamica es 123456.', 'Bancolombia: Haz tu compra con tu tarjeta y gana $50.000.']) {
      const r = await enviar({ origen: 'bancolombia', mensaje });
      expect(r.status).toBe(200);
      expect(r.json).toMatchObject({ estado: 'ignorado', mensaje: '' });
    }
    const nequi = await enviar({ origen: 'nequi', notificacion: '¡Activa tu Colchón y ahorra más!' });
    expect(nequi.json).toMatchObject({ estado: 'ignorado', mensaje: '' });
    expect(guardados()).toHaveLength(0);
  });

  it('un retiro se informa pero no se anota', async () => {
    const r = await enviar({ origen: 'bancolombia', mensaje: 'Bancolombia: Retiraste $100.000,00 en CAJERO CALLE 72 de tu cuenta *1234 el 03/12/2026.' });
    expect(r.status).toBe(200);
    expect(r.json.estado).toBe('omitido');
    expect(r.json.mensaje).toMatch(/^ℹ️ LukApp no lo anotó: Un retiro/);
    expect(guardados()).toHaveLength(0);
  });

  it('los datos escritos a mano desde el atajo de Bancolombia van a la cuenta de Bancolombia', async () => {
    const r = await enviar({ origen: 'bancolombia', monto: '12000', comercio: 'Panadería', categoria: 'Comida' });
    expect(r.status).toBe(201);
    expect(guardados()[0]).toMatchObject({ cuenta_id: BANCO, category: 'comida' });
  });

  it('un aviso de Nequi se guarda aunque no exista una cuenta Nequi, sin asociarlo', async () => {
    const r = await enviar({ origen: 'nequi', notificacion: 'Pagaste $18.500 COP en Café Central.', idempotency_key: '2026-12-03T10:00:00-05:00' });
    expect(r.status).toBe(201);
    expect(guardados()[0]).toMatchObject({ amount_cop: 18500, description: 'Café Central', cuenta_id: null });
  });

  it('solo_prueba devuelve la vista previa y no guarda nada', async () => {
    const r = await enviar({ monto: 9000, comercio: 'Tienda', solo_prueba: true });
    expect(r.status).toBe(200);
    expect(r.json.solo_prueba).toBe(true);
    expect(r.json.estado).toBe('prueba');
    expect(r.json.mensaje).toMatch(/^🧪 Prueba correcta/);
    expect(guardados()).toHaveLength(0);
  });

  it('Apple Pay y luego el SMS del mismo pago: queda uno solo y toma la tarjeta del SMS', async () => {
    const pago = await enviar({ origen: 'apple_pay', monto: '$45.000,00', comercio: 'Éxito', fecha: '2026-12-03' });
    expect(pago.status).toBe(201);
    const sms = await enviar({ origen: 'bancolombia', automatico: 'si', mensaje: 'Bancolombia: Compraste $45.000,00 en EXITO CALLE 80 con tu T.Cred *4321, el 03/12/2026 a las 16:25.' });
    expect(sms.status).toBe(200);
    expect(sms.json).toMatchObject({ estado: 'repetido', repetido: true, id: pago.json.id });
    expect(guardados()).toEqual([expect.objectContaining({ description: 'Éxito', amount_cop: 45000, cuenta_id: VISA })]);
  });

  it('el SMS y luego Apple Pay del mismo pago: Apple Pay no lo duplica', async () => {
    const sms = await enviar({ origen: 'bancolombia', mensaje: 'Bancolombia: Compraste $45.000,00 en EXITO CALLE 80 con tu T.Cred *4321, el 03/12/2026 a las 16:25.' });
    expect(sms.status).toBe(201);
    const pago = await enviar({ origen: 'apple_pay', monto: '45000', comercio: 'Éxito', fecha: '2026-12-03' });
    expect(pago.json).toMatchObject({ estado: 'repetido', id: sms.json.id });
    expect(pago.json.mensaje).toMatch(/^ℹ️ Ya estaba en LukApp/);
    expect(guardados()).toHaveLength(1);
  });

  it('dos compras iguales por el mismo camino son dos gastos', async () => {
    await enviar({ origen: 'bancolombia', mensaje: 'Bancolombia: Compraste $5.000,00 en CAFE con tu T.Cred *4321, el 03/12/2026 a las 08:00.' });
    await enviar({ origen: 'bancolombia', mensaje: 'Bancolombia: Compraste $5.000,00 en CAFE con tu T.Cred *4321, el 03/12/2026 a las 08:04.' });
    await enviar({ origen: 'apple_pay', monto: '7000', comercio: 'Tienda' });
    await enviar({ origen: 'apple_pay', monto: '7000', comercio: 'Tienda' });
    expect(guardados()).toHaveLength(4);
  });

  it('con el disparador de mensajes, una conversación que nombra a Bancolombia no se anota', async () => {
    const charla = await enviar({ origen: 'bancolombia', automatico: 'si', mensaje: 'Oye, ¿ya me pagaste los $20.000 que te presté? Te paso mi Bancolombia' });
    expect(charla.json).toMatchObject({ estado: 'ignorado', mensaje: '' });
    // Compartido a mano, el mismo texto sí se intenta leer: la persona lo eligió.
    const compartido = await enviar({ origen: 'bancolombia', mensaje: 'Pagaste $20.000 a JUAN' });
    expect(compartido.status).toBe(201);
    expect(guardados()).toHaveLength(1);
  });

  it('un dato inválido se explica en la notificación', async () => {
    const r = await enviar({ monto: 'cero', comercio: 'Tienda' });
    expect(r.status).toBe(400);
    expect(r.json.mensaje).toBe('⚠️ LukApp no anotó el movimiento: El monto no se entiende o no es positivo');
  });
});
