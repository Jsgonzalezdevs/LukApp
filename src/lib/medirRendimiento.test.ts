import { afterEach, describe, expect, it, vi } from 'vitest';

const manejadores: Record<string, (m: { name: string; value: number; navigationType: string }) => void> = {};
vi.mock('web-vitals', () => ({
  onLCP: (cb: never) => { manejadores.LCP = cb; },
  onCLS: (cb: never) => { manejadores.CLS = cb; },
  onINP: (cb: never) => { manejadores.INP = cb; },
  onFCP: (cb: never) => { manejadores.FCP = cb; },
  onTTFB: (cb: never) => { manejadores.TTFB = cb; },
}));

import { kbDeJsInicial, medirRendimiento, superficieDe } from './medirRendimiento';

const contexto = { dominioApp: false, instalada: false };

describe('superficieDe', () => {
  it('cuenta las páginas de producto y las legales como contenido, no como app', () => {
    for (const ruta of ['/precios', '/funciones', '/legal', '/eliminar-datos']) {
      expect(superficieDe(ruta, contexto)).toBe('blog');
    }
  });

  it('distingue portada, app y blog como lo hace el arranque', () => {
    expect(superficieDe('/', contexto)).toBe('portada');
    expect(superficieDe('/finanzas/', contexto)).toBe('portada');
    expect(superficieDe('/', { ...contexto, dominioApp: true })).toBe('app');
    expect(superficieDe('/', { ...contexto, instalada: true })).toBe('app');
    expect(superficieDe('/dinero', contexto)).toBe('app');
    expect(superficieDe('/blog/4x1000', contexto)).toBe('blog');
  });

  it('no mide las pantallas internas', () => {
    expect(superficieDe('/superadmin', contexto)).toBeNull();
    expect(superficieDe('/estadisticas/', contexto)).toBeNull();
  });
});

describe('kbDeJsInicial', () => {
  const origen = 'https://lukapp.app';
  const recurso = (name: string, startTime: number, encodedBodySize: number, decodedBodySize = encodedBodySize * 3) =>
    ({ name, startTime, encodedBodySize, decodedBodySize });

  it('suma solo el JS propio pedido antes de terminar la carga', () => {
    expect(kbDeJsInicial([
      recurso('https://lukapp.app/assets/index-a.js', 10, 30 * 1024),
      recurso('https://lukapp.app/assets/react-b.js', 12, 50 * 1024),
      recurso('https://lukapp.app/assets/index-c.css', 12, 40 * 1024),
      recurso('https://fonts.googleapis.com/x.js', 12, 99 * 1024),
      recurso('https://lukapp.app/assets/DineroView-d.js', 900, 70 * 1024),
    ], 500, origen)).toBe(80);
  });

  it('no cuenta como descarga lo que salió de la copia del service worker', () => {
    const crudo = 190 * 1024;
    expect(kbDeJsInicial([
      recurso('https://lukapp.app/assets/index-a.js', 10, 5 * 1024),
      recurso('https://lukapp.app/assets/react-b.js', 12, crudo, crudo),
    ], 500, origen)).toBeNull();
  });

  it('devuelve null si el navegador no reporta tamaños, en vez de un 0 falso', () => {
    expect(kbDeJsInicial([recurso('https://lukapp.app/assets/index-a.js', 10, 0)], 500, origen)).toBeNull();
    expect(kbDeJsInicial([], 500, origen)).toBeNull();
  });
});

describe('medirRendimiento', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  const esconder = () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('junta las métricas y las manda en un solo envío al esconder la página', async () => {
    const beacon = vi.fn((_ruta: string, _datos: Blob) => true);
    vi.stubGlobal('navigator', { sendBeacon: beacon, connection: { effectiveType: '3g' } });
    medirRendimiento();
    manejadores.LCP({ name: 'LCP', value: 2400.4, navigationType: 'navigate' });
    manejadores.CLS({ name: 'CLS', value: 0.05, navigationType: 'back-forward-cache' });
    esconder();

    expect(beacon).toHaveBeenCalledTimes(1);
    expect(beacon.mock.calls[0][0]).toBe('/api/rendimiento');
    const cuerpo = JSON.parse(await beacon.mock.calls[0][1].text());
    expect(cuerpo).toMatchObject({
      superficie: 'portada',
      conexion: '3g',
      instalada: false,
      muestras: [
        { metrica: 'LCP', valor: 2400, navegacion: 'navigate' },
        { metrica: 'CLS', valor: 0.05, navegacion: 'back-forward-cache' },
      ],
    });
    expect(cuerpo.vista).toMatch(/^[a-f0-9]{16}$/);
    expect(cuerpo.version).toMatch(/^\d+\.\d+\.\d+$/);
    // Una segunda salida sin métricas nuevas no manda nada vacío.
    esconder();
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  it('no manda nada si la persona rechazó la analítica después de empezar a medir', () => {
    const beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon: beacon });
    medirRendimiento();
    manejadores.LCP({ name: 'LCP', value: 1800, navigationType: 'navigate' });
    localStorage.setItem('lukapp_analitica_detallada', 'esencial');
    esconder();
    expect(beacon).not.toHaveBeenCalled();
  });
});
