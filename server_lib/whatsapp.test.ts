import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Cajita } from '../src/features/lukapp/data/modelos.ts';
import {
  AYUDA, type ContextoPersona, aFilas, botonDeshacer, codigoDeConexion, correoOculto, generarCodigo,
  hashCodigo, interpretar, leerBotonDeshacer, leerMensajes, respuestaDeRegistro, validarFirmaMeta,
} from './whatsapp.ts';

const cajita = (id: string, nombre: string, tipo: Cajita['tipo']) => ({ id, nombre, tipo, archivedAt: null }) as Cajita;
const contexto: ContextoPersona = {
  cajitas: [cajita('nq', 'Nequi', 'cuenta'), cajita('bc', 'Bancolombia', 'cuenta'), cajita('vs', 'Visa', 'tarjeta')],
  categorias: [{ id: 'cat-mascotas', nombre: 'Mascotas', icon: 'x', color: '#000000', createdAt: '', archivedAt: null }],
  historial: [],
};
const HOY = '2026-12-23';
const leer = (mensaje: string) => interpretar(mensaje, contexto);
const movimientos = (mensaje: string) => {
  const lectura = leer(mensaje);
  if (lectura.tipo !== 'movimientos') throw new Error(`No se anotó: ${lectura.respuesta}`);
  return aFilas(lectura.movimientos, 'usuario', 'wamid.1', HOY);
};
const respuesta = (mensaje: string) => {
  const lectura = leer(mensaje);
  if (lectura.tipo !== 'respuesta') throw new Error(`Se anotó: ${JSON.stringify(lectura.movimientos)}`);
  return lectura.respuesta;
};

describe('firma de Meta', () => {
  const cuerpo = Buffer.from('{"a":"ñ"}');
  const firma = `sha256=${createHmac('sha256', 'secreto').update(cuerpo).digest('hex')}`;

  it('acepta solo el cuerpo exacto firmado con el secreto de la app', () => {
    expect(validarFirmaMeta('secreto', firma, cuerpo)).toBe(true);
    expect(validarFirmaMeta('otro', firma, cuerpo)).toBe(false);
    expect(validarFirmaMeta('secreto', firma, Buffer.from('{"a":"n"}'))).toBe(false);
    expect(validarFirmaMeta('secreto', 'sha256=zz', cuerpo)).toBe(false);
    expect(validarFirmaMeta('secreto', undefined, cuerpo)).toBe(false);
    expect(validarFirmaMeta(undefined, firma, cuerpo)).toBe(false);
  });
});

describe('leerMensajes', () => {
  const aviso = (valor: Record<string, unknown>, numero = '100') =>
    ({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: numero }, ...valor } }] }] });

  it('lee texto, nota de voz y botón, con o sin el teléfono a la vista', () => {
    const { mensajes } = leerMensajes(aviso({
      contacts: [{ user_id: 'CO.1' }],
      messages: [
        { id: 'a', from: '573001234567', from_user_id: 'CO.1', type: 'text', text: { body: 'taxi 12 mil' } },
        { id: 'b', from_user_id: 'CO.1', type: 'audio', audio: { id: 'media-1' } },
        { id: 'c', type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'deshacer:1:a' } } },
        { id: 'd', from_user_id: 'CO.1', type: 'image', image: { id: 'x' } },
      ],
    }), '100');
    expect(mensajes).toEqual([
      { id: 'a', usuario: 'CO.1', telefono: '573001234567', contenido: { tipo: 'texto', texto: 'taxi 12 mil' } },
      { id: 'b', usuario: 'CO.1', telefono: null, contenido: { tipo: 'audio', mediaId: 'media-1' } },
      { id: 'c', usuario: 'CO.1', telefono: null, contenido: { tipo: 'boton', id: 'deshacer:1:a' } },
      { id: 'd', usuario: 'CO.1', telefono: null, contenido: { tipo: 'otro' } },
    ]);
  });

  it('ignora estados de entrega, avisos del sistema, otros números y basura', () => {
    expect(leerMensajes(aviso({ statuses: [{ id: 'x', status: 'read' }] }), '100').mensajes).toEqual([]);
    expect(leerMensajes(aviso({ messages: [{ id: 's', from_user_id: 'CO.1', type: 'system' }] }), '100').mensajes).toEqual([]);
    expect(leerMensajes(aviso({ messages: [{ id: 'a', from_user_id: 'CO.1', type: 'text', text: { body: 'x' } }] }, '999'), '100').mensajes).toEqual([]);
    for (const basura of [null, 'x', {}, { entry: 'x' }, { entry: [null] }]) expect(leerMensajes(basura, '100').mensajes).toEqual([]);
  });

  it('sin el id de la persona no adivina de quién es: lo cuenta para avisar', () => {
    const lectura = leerMensajes(aviso({ messages: [{ id: 'a', from: '573001234567', type: 'text', text: { body: 'x' } }] }), '100');
    expect(lectura).toEqual({ mensajes: [], sinIdentidad: 1 });
  });
});

describe('código de conexión', () => {
  it('el mensaje que arma la app se reconoce, también en minúsculas o sin guion', () => {
    for (let i = 0; i < 50; i += 1) {
      const codigo = generarCodigo();
      expect(codigoDeConexion(`Conectar LukApp ${codigo}`)).toBe(codigo);
      expect(hashCodigo(codigo.toLowerCase().replace('-', ''))).toBe(hashCodigo(codigo));
    }
    expect(codigoDeConexion('conectar lukapp k7m2q9xd')).toBe('K7M2Q9XD');
    expect(codigoDeConexion('conectar lukapp')).toBeNull();
    expect(codigoDeConexion('almuerzo 18 mil')).toBeNull();
  });

  it('el correo se reconoce sin quedar escrito en el chat', () => {
    expect(correoOculto('juliana@gmail.com')).toBe('ju***@gmail.com');
    expect(correoOculto('')).toBe('tu cuenta');
  });
});

describe('interpretar', () => {
  it('anota lo que la gente escribe de verdad', () => {
    expect(movimientos('almuerzo 18 mil')).toMatchObject([{ kind: 'gasto', amount_cop: 18000, category: 'comida', occurred_on: HOY }]);
    expect(movimientos('18000 almuerzo')).toMatchObject([{ amount_cop: 18000, category: 'comida' }]);
    expect(movimientos('30 lucas de taxi con Nequi')).toMatchObject([{ amount_cop: 30000, category: 'transporte', cuenta_id: 'nq' }]);
    expect(movimientos('me pagaron 2 millones de nómina')).toMatchObject([{ kind: 'ingreso', amount_cop: 2000000 }]);
    expect(movimientos('croquetas 45.000 mascotas')).toMatchObject([{ amount_cop: 45000, category: 'cat-mascotas' }]);
    expect(movimientos('almuerzo 15 mil y taxi 8 mil')).toMatchObject([{ amount_cop: 15000 }, { amount_cop: 8000 }]);
  });

  it('una compra a cuotas guarda las dos columnas que la base exige juntas', () => {
    expect(movimientos('compré un televisor por 1.200.000 a 12 cuotas con Visa'))
      .toMatchObject([{ cuenta_id: 'vs', cuotas_total: 12, cuota_cop: 100000 }]);
    expect(movimientos('almuerzo 18 mil')).toMatchObject([{ cuotas_total: null, cuota_cop: null }]);
  });

  it('una charla o una pregunta no se vuelve un gasto', () => {
    for (const charla of ['hola', 'gracias!', '¿cuánto gasté en 2026?', 'cuánto gasté en 2026', '']) expect(respuesta(charla)).toBe(AYUDA);
    expect(respuesta('nos vemos a las 8')).toContain('No lo anoté');
    expect(respuesta('mi número es 3001234567')).toContain('parece un teléfono');
  });

  it('pregunta lo que falta en vez de guardar un monto absurdo', () => {
    expect(respuesta('café')).toContain('¿Cuánto fue?');
    expect(respuesta('gasté 50 en mercado')).toContain('«50 mil»');
  });

  it('con una parte dudosa no guarda ninguna, para no duplicar al reenviar', () => {
    expect(respuesta('almuerzo 15 mil y 20 de farmacia')).toContain('«20 mil»');
  });

  it('lo que mueve saldos no se anota como gasto', () => {
    for (const orden of [
      'pagué la tarjeta Visa 200 mil', 'tengo 300 mil en Nequi', 'pasa 50 mil de Nequi a Bancolombia',
      'pasé 50 mil de Nequi a Bancolombia', 'moví 50 mil de Nequi a Bancolombia', 'saqué 100 mil de Bancolombia',
    ]) expect(respuesta(orden)).toContain('mueve plata entre tus cuentas');
  });

  it('darle plata a otra persona, o comprar pagando con una cuenta, sí es un gasto', () => {
    for (const gasto of ['le pasé 50 mil a mi mamá de Nequi', 'transferí 50 mil a Juan', 'pasé por el Éxito y gasté 50 mil', 'mercado 50 mil con Bancolombia']) {
      expect(movimientos(gasto)).toMatchObject([{ kind: 'gasto', amount_cop: 50000 }]);
    }
  });

  it('limita el largo y la cantidad de un solo mensaje', () => {
    expect(respuesta('a'.repeat(700))).toContain('muy largo');
    expect(respuesta(Array.from({ length: 11 }, (_, i) => `taxi ${i + 1} mil`).join('\n'))).toContain('de a 10');
  });
});

describe('ids, deshacer y respuesta', () => {
  it('el mismo mensaje da siempre el mismo id, y otra cuenta da otro', () => {
    const lectura = leer('almuerzo 15 mil y taxi 8 mil');
    if (lectura.tipo !== 'movimientos') throw new Error('se esperaba anotar');
    const ids = (usuario: string, mensaje: string) => aFilas(lectura.movimientos, usuario, mensaje, HOY).map((f) => f.id);
    expect(ids('u1', 'm1')).toEqual(ids('u1', 'm1'));
    expect(new Set([...ids('u1', 'm1'), ...ids('u2', 'm1'), ...ids('u1', 'm2')]).size).toBe(6);
  });

  it('el botón vuelve a leerse y rechaza cantidades inventadas', () => {
    expect(leerBotonDeshacer(botonDeshacer(2, 'wamid.HBg=='))).toEqual({ cuantos: 2, mensajeId: 'wamid.HBg==' });
    for (const malo of ['deshacer:0:a', 'deshacer:99:a', 'deshacer:1:', 'otro']) expect(leerBotonDeshacer(malo)).toBeNull();
  });

  it('la respuesta dice todo lo que se guardó', () => {
    const una = movimientos('30 lucas de taxi con Nequi');
    expect(respuestaDeRegistro(una, contexto, HOY)).toBe('✅ Anotado en LukApp: Gasto de $30.000 en Taxi · 🚗 Transporte · Nequi');
    const otroDia = respuestaDeRegistro([{ ...una[0]!, occurred_on: '2026-12-22' }], contexto, HOY, 'treinta lucas de taxi');
    expect(otroDia).toMatch(/^🎙️ «treinta lucas de taxi»\n/);
    expect(otroDia).toContain('📅 22');
    const dos = respuestaDeRegistro(movimientos('almuerzo 15 mil y taxi 8 mil'), contexto, HOY);
    expect(dos.split('\n')).toHaveLength(3);
    expect(dos).toContain('Anoté 2 movimientos');
  });
});
