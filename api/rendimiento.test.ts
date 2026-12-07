import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from './rendimiento';

const entornoOriginal = { ...process.env };
const fetchOriginal = globalThis.fetch;

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

const peticion = (cuerpo: unknown, ua = ANDROID, metodo = 'POST') => new Request('https://lukapp.app/api/rendimiento', {
  method: metodo,
  headers: { 'content-type': 'application/json', 'user-agent': ua },
  ...(metodo === 'POST' ? { body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) } : {}),
});

const ENVIO = {
  vista: '0123456789abcdef',
  superficie: 'app',
  version: '12.3.0',
  conexion: '4g',
  instalada: true,
  muestras: [
    { metrica: 'LCP', valor: 3100.2, navegacion: 'navigate' },
    { metrica: 'JS', valor: 117.64, navegacion: 'navigate' },
  ],
};

let fetchSimulado: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://proyecto.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-publica';
  fetchSimulado = vi.fn(async () => new Response(null, { status: 201 }));
  globalThis.fetch = fetchSimulado as unknown as typeof fetch;
});

afterEach(() => {
  for (const clave of Object.keys(process.env)) {
    if (!(clave in entornoOriginal)) delete process.env[clave];
  }
  Object.assign(process.env, entornoOriginal);
  globalThis.fetch = fetchOriginal;
});

describe('registro de rendimiento', () => {
  it('guarda una fila por métrica con el tipo de dispositivo y nada del user agent', async () => {
    const respuesta = await handler(peticion(ENVIO));
    expect(respuesta.status).toBe(204);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);

    const [url, opciones] = fetchSimulado.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://proyecto.supabase.co/rest/v1/rendimiento_web');
    const filas = JSON.parse(String(opciones.body));
    expect(filas).toEqual([
      { vista: '0123456789abcdef', metrica: 'LCP', valor: 3100, navegacion: 'navigate', superficie: 'app', dispositivo: 'movil', conexion: '4g', instalada: true, version: '12.3.0' },
      { vista: '0123456789abcdef', metrica: 'JS', valor: 117.6, navegacion: 'navigate', superficie: 'app', dispositivo: 'movil', conexion: '4g', instalada: true, version: '12.3.0' },
    ]);
    expect(String(opciones.body)).not.toContain('Android');
  });

  it('responde igual y no guarda nada si el envío no es válido', async () => {
    for (const cuerpo of ['no-es-json', { ...ENVIO, vista: 'corta' }, { ...ENVIO, muestras: [{ metrica: 'LCP', valor: -5 }] }]) {
      expect((await handler(peticion(cuerpo))).status).toBe(204);
    }
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('ignora robots y cuerpos demasiado grandes', async () => {
    expect((await handler(peticion(ENVIO, 'Googlebot/2.1 (+http://www.google.com/bot.html)'))).status).toBe(204);
    expect((await handler(peticion(`${JSON.stringify(ENVIO)}${' '.repeat(5000)}`))).status).toBe(204);
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('no guarda nada si el despliegue no tiene Supabase configurado', async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_URL;
    expect((await handler(peticion(ENVIO))).status).toBe(204);
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('solo acepta POST', async () => {
    expect((await handler(peticion(null, ANDROID, 'GET'))).status).toBe(405);
  });
});
