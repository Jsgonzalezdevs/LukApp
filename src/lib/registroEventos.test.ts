import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accionDeAuth,
  colaParaPruebas,
  configurarRegistroEventos,
  describirPeticion,
  enviarRegistro,
  observarFetch,
  registrarEvento,
  reiniciarRegistroParaPruebas,
  usuarioDeToken,
} from './registroEventos';

const BASE = 'https://proyecto.supabase.co';
const jwt = (carga: object) => `x.${btoa(JSON.stringify(carga)).replace(/=+$/, '')}.y`;
const TOKEN = jwt({ sub: 'u-1', role: 'authenticated' });

const esperarMicrotareas = () => new Promise((r) => setTimeout(r, 0));

describe('registroEventos', () => {
  beforeEach(() => reiniciarRegistroParaPruebas());
  afterEach(() => vi.restoreAllMocks());

  it('reconoce tablas, rpc, auth y deja fuera su propia tabla', () => {
    expect(describirPeticion(`${BASE}/rest/v1/transacciones?select=*`, BASE)).toEqual({ tipo: 'datos', nombre: 'transacciones', ruta: '/rest/v1/transacciones' });
    expect(describirPeticion(`${BASE}/rest/v1/rpc/guardar_movimiento`, BASE)?.tipo).toBe('rpc');
    expect(describirPeticion(`${BASE}/auth/v1/token?grant_type=password`, BASE)?.nombre).toBe('token');
    expect(describirPeticion(`${BASE}/rest/v1/registro_eventos`, BASE)).toBeNull();
    expect(describirPeticion('https://otro.com/api', BASE)).toBeNull();
  });

  it('solo anota las acciones de cuenta que importan', () => {
    expect(accionDeAuth('POST', 'token', `${BASE}/auth/v1/token?grant_type=password`)).toBe('Inició sesión');
    expect(accionDeAuth('POST', 'token', `${BASE}/auth/v1/token?grant_type=refresh_token`)).toBeNull();
    expect(accionDeAuth('POST', 'logout', '')).toBe('Cerró sesión');
    expect(accionDeAuth('GET', 'user', '')).toBeNull();
  });

  it('lee el usuario solo de tokens de sesión', () => {
    expect(usuarioDeToken(TOKEN)).toBe('u-1');
    expect(usuarioDeToken(jwt({ role: 'anon' }))).toBeNull();
    expect(usuarioDeToken('basura')).toBeNull();
  });

  it('funde eventos iguales seguidos en una fila con veces', () => {
    registrarEvento({ tipo: 'actividad', accion: 'Guardó · transacciones', ruta: '/rest/v1/transacciones' });
    registrarEvento({ tipo: 'actividad', accion: 'Guardó · transacciones', ruta: '/rest/v1/transacciones' });
    registrarEvento({ tipo: 'actividad', accion: 'Eliminó · transacciones', ruta: '/rest/v1/transacciones' });
    expect(colaParaPruebas().map((f) => [f.accion, f.veces])).toEqual([
      ['Guardó · transacciones', 2],
      ['Eliminó · transacciones', 1],
    ]);
  });

  it('anota escrituras y fallos, pero no lecturas exitosas', async () => {
    const interno = vi.fn(async (entrada: RequestInfo | URL) => {
      const url = String(entrada);
      if (url.includes('presupuestos')) return new Response(JSON.stringify({ code: '42501', message: 'permission denied', details: 'Key (monto)=(500)' }), { status: 403 });
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;
    const f = observarFetch(BASE, interno);
    await f(`${BASE}/rest/v1/transacciones?select=*`);
    await f(`${BASE}/rest/v1/transacciones`, { method: 'POST' });
    await f(`${BASE}/rest/v1/presupuestos`, { method: 'PATCH' });
    await esperarMicrotareas();
    const cola = colaParaPruebas();
    expect(cola.map((e) => [e.tipo, e.accion])).toEqual([
      ['actividad', 'Guardó · transacciones'],
      ['error', 'Falló PATCH presupuestos'],
    ]);
    // El detalle de Postgres puede traer valores de la fila: no se guarda.
    expect(cola[1]!.detalle).toBe('42501 · permission denied');
  });

  it('sin sesión solo envía errores, y con sesión firma con el usuario', async () => {
    const enviar = vi.fn(async () => new Response(null, { status: 201 }));
    let token: string | null = null;
    configurarRegistroEventos({ url: BASE, clave: 'pub', obtenerToken: async () => token, fetchCrudo: enviar as unknown as typeof fetch });

    registrarEvento({ tipo: 'actividad', accion: 'Guardó · x' });
    registrarEvento({ tipo: 'error', accion: 'Error de JavaScript' });
    await enviarRegistro();
    let filas = JSON.parse((enviar.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ tipo: 'error', usuario_id: null, origen: 'app' });

    token = TOKEN;
    registrarEvento({ tipo: 'actividad', accion: 'Guardó · x' });
    await enviarRegistro();
    const [, init] = enviar.mock.calls[1] as unknown as [string, RequestInit];
    filas = JSON.parse(init.body as string);
    expect(filas[0]).toMatchObject({ tipo: 'actividad', usuario_id: 'u-1' });
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('registrar nunca lanza aunque el envío falle', async () => {
    configurarRegistroEventos({ url: BASE, clave: 'pub', obtenerToken: async () => { throw new Error('x'); }, fetchCrudo: vi.fn() as unknown as typeof fetch });
    registrarEvento({ tipo: 'error', accion: 'algo' });
    await expect(enviarRegistro()).resolves.toBeUndefined();
  });
});
