import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import {
  type FilaEventoServidor,
  anotarEventoServidor,
  capturarExcepcionRuta,
  clienteDePeticion,
  versionDePeticion,
  colaServidorParaPruebas,
  completarCorreos,
  middlewareRegistroEventos,
  nombreDeAccion,
  normalizarRuta,
  reiniciarColaServidor,
  responderFalloInterno,
} from './registroEventos.ts';
import { filtroBusqueda, limpiarBusqueda, terminosExtra } from './rutas/eventos.ts';
import { olvidarIdentidadesVerificadas, recordarIdentidadVerificada } from './identidadesVerificadas.ts';

const jwt = (carga: object) => `x.${Buffer.from(JSON.stringify(carga)).toString('base64url')}.y`;
const TOKEN_VERDADERO = jwt({ sub: 'u1', email: 'a@b.co', role: 'authenticated' });
const TOKEN_FALSO = TOKEN_VERDADERO.replace(/\.y$/, '.firma-inventada');

const levantar = async () => {
  const app = express();
  app.use(middlewareRegistroEventos('9.9.9'));
  app.use(express.json());
  app.get('/api/datos', (_req, res) => res.json({ ok: true }));
  // Hace lo que los guardias de nucleo.ts cuando Supabase acepta el token.
  app.post('/api/asesor-ia', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '') ?? '';
    if (token === TOKEN_VERDADERO) recordarIdentidadVerificada(token, { id: 'u1', email: 'a@b.co' });
    res.json({ ok: true });
  });
  app.post('/api/roto', (_req, res) => res.status(500).json({ error: 'Se cayó el modelo', secreto: 'no' }));
  app.post('/api/privado', (_req, res) => res.status(401).json({ error: 'Token inválido' }));
  app.post('/api/explota', () => {
    throw { code: '42P01', message: 'relation "public.perfiles" does not exist' };
  });
  app.post('/api/falla-base', (_req, res) =>
    responderFalloInterno(res, new Error('duplicate key value violates unique constraint "perfiles_pkey"'), 'No se pudo guardar.'));
  app.use(capturarExcepcionRuta);
  const servidor = app.listen(0);
  const { port } = servidor.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, cerrar: () => servidor.close() };
};

const esperar = () => new Promise((r) => setTimeout(r, 20));

describe('registro de eventos del servidor', () => {
  beforeEach(() => {
    reiniciarColaServidor();
    olvidarIdentidadesVerificadas();
  });

  it('agrupa rutas con ids y les pone nombre legible', () => {
    expect(normalizarRuta('/api/asesor/memoria/0b8e0b8e-431b-4ddb-bd12-c3d48267aaaa?x=1')).toBe('/api/asesor/memoria/:id');
    expect(nombreDeAccion('DELETE', '/api/asesor/memoria/:id')).toBe('Borró un recuerdo del asesor');
    expect(nombreDeAccion('POST', '/api/otra-cosa')).toBe('POST /api/otra-cosa');
  });

  it('anota escrituras y fallos con su motivo, no lecturas, y no confía en tokens rechazados', async () => {
    const { url, cerrar } = await levantar();
    const auth = { Authorization: `Bearer ${TOKEN_VERDADERO}` };
    try {
      await fetch(`${url}/api/datos`, { headers: auth });
      await fetch(`${url}/api/asesor-ia`, { method: 'POST', headers: auth });
      await fetch(`${url}/api/roto`, { method: 'POST', headers: auth });
      // Mismos datos, otra firma: Supabase lo rechazaría y la ruta contesta 401.
      await fetch(`${url}/api/privado`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN_FALSO}` } });
      await esperar();
    } finally {
      cerrar();
    }
    const cola = colaServidorParaPruebas();
    expect(cola.map((f) => [f.tipo, f.accion, f.estado])).toEqual([
      ['actividad', 'Preguntó al asesor IA', 200],
      ['error', 'Falló: POST /api/roto', 500],
      ['error', 'Falló: POST /api/privado', 401],
    ]);
    expect(cola[0]!.usuario_id).toBe('u1');
    expect(cola[1]!.detalle).toBe('Se cayó el modelo');
    expect(cola[1]!.usuario_id).toBe('u1');
    expect(cola[2]!.usuario_id).toBeNull();
  });

  it('no le atribuye a nadie un token que Supabase no confirmó, aunque diga ser de otra persona', async () => {
    const { url, cerrar } = await levantar();
    try {
      // Antes bastaba con poner el id y el correo de alguien en un JWT inventado.
      await fetch(`${url}/api/roto`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN_FALSO}` } });
      await fetch(`${url}/api/asesor-ia`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN_FALSO}` } });
      await esperar();
    } finally {
      cerrar();
    }
    const cola = colaServidorParaPruebas();
    expect(cola.map((f) => [f.ruta, f.usuario_id, f.usuario_email])).toEqual([
      ['/api/roto', null, null],
      ['/api/asesor-ia', null, null],
    ]);
  });

  it('no le muestra a la app el texto interno de un fallo, pero sí lo anota', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { url, cerrar } = await levantar();
    const respuestas: Array<[number, unknown]> = [];
    try {
      for (const peticion of [
        fetch(`${url}/api/explota`, { method: 'POST' }),
        fetch(`${url}/api/falla-base`, { method: 'POST' }),
        fetch(`${url}/api/asesor-ia`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{roto' }),
      ]) {
        const respuesta = await peticion;
        respuestas.push([respuesta.status, await respuesta.json()]);
      }
      await esperar();
    } finally {
      cerrar();
      consola.mockRestore();
    }
    expect(respuestas).toEqual([
      [500, { error: 'Algo falló de nuestro lado. Intenta de nuevo en un momento.' }],
      [500, { error: 'No se pudo guardar.' }],
      [400, { error: 'La solicitud no es válida.' }],
    ]);
    const cola = colaServidorParaPruebas();
    const detalle = (ruta: string) => cola.find((fila) => fila.ruta === ruta)?.detalle;
    expect(detalle('/api/explota')).toBe(
      'Algo falló de nuestro lado. Intenta de nuevo en un momento.\n42P01: relation "public.perfiles" does not exist',
    );
    expect(detalle('/api/falla-base')).toContain('perfiles_pkey');
    expect(detalle('/api/asesor-ia')).toContain('SyntaxError');
  });

  it('anota desde qué app llegó cada petición', async () => {
    const { url, cerrar } = await levantar();
    const auth = { Authorization: `Bearer ${jwt({ sub: 'u1', email: 'a@b.co', role: 'authenticated' })}` };
    try {
      await fetch(`${url}/api/asesor-ia`, { method: 'POST', headers: { ...auth, 'X-LukApp-Cliente': 'pwa-movil' } });
      await fetch(`${url}/api/asesor-ia`, { method: 'POST', headers: { ...auth, 'User-Agent': 'LukAppAndroid/12.6.0' } });
      await fetch(`${url}/api/asesor-ia`, { method: 'POST', headers: auth });
      await esperar();
    } finally {
      cerrar();
    }
    // Misma acción y misma persona, pero de apps distintas: no se juntan.
    expect(colaServidorParaPruebas().map((f) => f.dispositivo)).toEqual(['pwa-movil', 'android-play', null]);
    // Sin versión declarada queda la del servidor, marcada para no confundirla.
    expect(colaServidorParaPruebas().map((f) => f.version_app)).toEqual(['api-9.9.9', '12.6.0', 'api-9.9.9']);
  });

  it('confía en la cabecera solo si trae un valor conocido', () => {
    const peticion = (cabeceras: Record<string, string>) => ({ get: (nombre: string) => cabeceras[nombre.toLowerCase()] }) as never;
    expect(clienteDePeticion(peticion({ 'x-lukapp-cliente': 'web-escritorio' }))).toBe('web-escritorio');
    expect(clienteDePeticion(peticion({ 'x-lukapp-cliente': '<script>', 'user-agent': 'okhttp/4.12.0' }))).toBe('android-play');
    expect(clienteDePeticion(peticion({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }))).toBe('movil');
    expect(clienteDePeticion(peticion({}))).toBeNull();
  });

  it('guarda la versión de la app, no la del servidor, cuando la app la dice', () => {
    const peticion = (cabeceras: Record<string, string>) => ({ get: (nombre: string) => cabeceras[nombre.toLowerCase()] }) as never;
    expect(versionDePeticion(peticion({ 'x-lukapp-version': '12.4.1' }), '12.6.1')).toBe('12.4.1');
    expect(versionDePeticion(peticion({ 'user-agent': 'LukAppAndroid/12.6.1' }), '12.6.1')).toBe('12.6.1');
    expect(versionDePeticion(peticion({ 'x-lukapp-version': 'x'.repeat(30) }), '12.6.1')).toBe('api-12.6.1');
    expect(versionDePeticion(peticion({}), null)).toBeNull();
  });

  it('no junta dos fallos seguidos si el motivo es distinto', () => {
    const base: FilaEventoServidor = {
      tipo: 'error', origen: 'servidor', usuario_id: null, usuario_email: null, accion: 'Falló: x', ruta: '/api/x',
      estado: 401, duracion_ms: 1, veces: 1, detalle: 'Llave ···aaaa', version_app: null, dispositivo: null,
    };
    anotarEventoServidor({ ...base });
    anotarEventoServidor({ ...base });
    anotarEventoServidor({ ...base, detalle: 'Llave ···bbbb' });
    expect(colaServidorParaPruebas().map((f) => [f.detalle, f.veces])).toEqual([['Llave ···aaaa', 2], ['Llave ···bbbb', 1]]);
  });

  it('pone el correo a las filas que solo traen usuario, buscando una vez por persona', async () => {
    const fila = (usuario_id: string | null, usuario_email: string | null): FilaEventoServidor => ({
      tipo: 'actividad', origen: 'servidor', usuario_id, usuario_email, accion: 'a', ruta: '/api/a',
      estado: 200, duracion_ms: 1, veces: 1, detalle: null, version_app: null, dispositivo: null,
    });
    const lote = [fila('u1', null), fila('u1', null), fila('u2', 'ya@tiene.co'), fila(null, null), fila('u3', null)];
    const pedidos: string[] = [];
    await completarCorreos(lote, async (id) => {
      pedidos.push(id);
      if (id === 'u3') throw new Error('Auth no responde');
      return `${id}@correo.co`;
    });
    expect(pedidos).toEqual(['u1', 'u3']);
    expect(lote.map((f) => f.usuario_email)).toEqual(['u1@correo.co', 'u1@correo.co', 'ya@tiene.co', null, null]);
  });

  it('limpia la búsqueda para que no rompa el filtro de PostgREST', () => {
    expect(limpiarBusqueda('ana@correo.co,(x)')).toBe('ana@correo.co x');
    expect(limpiarBusqueda('a')).toBeNull();
    expect(limpiarBusqueda(5)).toBeNull();
    // Los nombres técnicos que manda la pantalla pasan por la misma limpieza.
    expect(terminosExtra(['transacciones', 'x),usuario_email.neq.(', 'transacciones'])).toEqual(['transacciones', 'x usuario_email.neq.']);
    expect(terminosExtra('sincronizar_racha')).toEqual(['sincronizar_racha']);
    expect(terminosExtra(Array.from({ length: 30 }, (_, i) => `t${i}`))).toHaveLength(15);
    expect(filtroBusqueda('movimientos', ['transacciones'])).toBe(
      'usuario_email.ilike.*movimientos*,accion.ilike.*movimientos*,ruta.ilike.*movimientos*,detalle.ilike.*movimientos*,'
      + 'accion.ilike.*transacciones*,ruta.ilike.*transacciones*',
    );
    expect(filtroBusqueda(null, [])).toBeNull();
  });
});
