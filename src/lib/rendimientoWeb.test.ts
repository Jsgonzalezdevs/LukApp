import { describe, expect, it } from 'vitest';
import { CLSThresholds, FCPThresholds, INPThresholds, LCPThresholds, TTFBThresholds } from 'web-vitals';
import {
  type FilaRendimientoWeb,
  UMBRALES,
  calificar,
  limpiarEnvio,
  percentil,
  resumirRendimientoWeb,
} from './rendimientoWeb';

const envio = (cambios: Record<string, unknown> = {}) => ({
  vista: 'a1b2c3d4e5f60718',
  superficie: 'portada',
  version: '12.3.0',
  conexion: '4g',
  instalada: false,
  muestras: [
    { metrica: 'LCP', valor: 2412.7, navegacion: 'navigate' },
    { metrica: 'CLS', valor: 0.123456, navegacion: 'navigate' },
  ],
  ...cambios,
});

describe('umbrales', () => {
  it('son los mismos que usa web-vitals', () => {
    expect(UMBRALES.LCP).toEqual(LCPThresholds);
    expect(UMBRALES.CLS).toEqual(CLSThresholds);
    expect(UMBRALES.INP).toEqual(INPThresholds);
    expect(UMBRALES.FCP).toEqual(FCPThresholds);
    expect(UMBRALES.TTFB).toEqual(TTFBThresholds);
  });

  it('califica con los bordes incluidos en el tramo mejor', () => {
    expect(calificar('LCP', 2500)).toBe('buena');
    expect(calificar('LCP', 2501)).toBe('mejorable');
    expect(calificar('LCP', 4001)).toBe('mala');
    expect(calificar('CLS', 0)).toBe('buena');
    expect(calificar('CLS', 0.25)).toBe('mejorable');
    expect(calificar('JS', 9999)).toBeNull();
  });
});

describe('limpiarEnvio', () => {
  it('acepta un envío válido y redondea cada métrica a su unidad', () => {
    expect(limpiarEnvio(envio())).toEqual({
      vista: 'a1b2c3d4e5f60718',
      superficie: 'portada',
      version: '12.3.0',
      conexion: '4g',
      instalada: false,
      muestras: [
        { metrica: 'LCP', valor: 2413, navegacion: 'navigate' },
        { metrica: 'CLS', valor: 0.1235, navegacion: 'navigate' },
      ],
    });
  });

  it('deja la conexión vacía si no es una conocida, pero no descarta el envío', () => {
    expect(limpiarEnvio(envio({ conexion: 'wifi' }))?.conexion).toBeNull();
  });

  it('se queda con la última si una métrica llega repetida', () => {
    const limpio = limpiarEnvio(envio({ muestras: [{ metrica: 'CLS', valor: 0.05 }, { metrica: 'CLS', valor: 0.2 }] }));
    expect(limpio?.muestras).toEqual([{ metrica: 'CLS', valor: 0.2, navegacion: null }]);
  });

  it.each([
    ['sin vista', { vista: undefined }],
    ['vista con caracteres raros', { vista: "x'; drop table" }],
    ['superficie interna', { superficie: 'superadmin' }],
    ['versión inventada', { version: 'latest' }],
    ['sin muestras', { muestras: [] }],
    ['demasiadas muestras', { muestras: Array.from({ length: 7 }, () => ({ metrica: 'LCP', valor: 1 })) }],
    ['métrica desconocida', { muestras: [{ metrica: 'FID', valor: 10 }] }],
    ['valor negativo', { muestras: [{ metrica: 'LCP', valor: -1 }] }],
    ['valor no numérico', { muestras: [{ metrica: 'LCP', valor: '2500' }] }],
    ['LCP de más de dos minutos', { muestras: [{ metrica: 'LCP', valor: 120_001 }] }],
    ['CLS absurdo', { muestras: [{ metrica: 'CLS', valor: 51 }] }],
    ['navegación desconocida', { muestras: [{ metrica: 'LCP', valor: 1, navegacion: 'teleport' }] }],
  ])('descarta el envío entero: %s', (_caso, cambios) => {
    expect(limpiarEnvio(envio(cambios))).toBeNull();
  });

  it('descarta lo que no es un objeto', () => {
    expect(limpiarEnvio(null)).toBeNull();
    expect(limpiarEnvio('LCP=1')).toBeNull();
    expect(limpiarEnvio([envio()])).toBeNull();
  });
});

describe('percentil', () => {
  it('devuelve un valor que de verdad ocurrió', () => {
    expect(percentil([], 75)).toBeNull();
    expect(percentil([10], 75)).toBe(10);
    expect(percentil([1, 2, 3, 4], 75)).toBe(3);
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 75)).toBe(8);
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50)).toBe(5);
  });
});

describe('resumirRendimientoWeb', () => {
  const fila = (vista: string, metrica: string, valor: number, extra: Partial<FilaRendimientoWeb> = {}): FilaRendimientoWeb => ({
    vista, metrica, valor, superficie: 'portada', dispositivo: 'movil', version: '12.3.0', ...extra,
  });

  it('junta por carga, se queda con el mayor de cada métrica y separa por dispositivo', () => {
    const resumen = resumirRendimientoWeb([
      fila('v1', 'LCP', 2000),
      fila('v1', 'CLS', 0.02),
      fila('v1', 'CLS', 0.3), // la misma carga mandó otra vez al esconderse: gana la definitiva
      fila('v2', 'LCP', 5000),
      fila('v3', 'LCP', 1200, { dispositivo: 'escritorio' }),
    ]);

    const movil = resumen.porDispositivo.movil;
    expect(movil.vistas).toBe(2);
    expect(movil.metricas.CLS).toEqual({ p75: 0.3, mediana: 0.3, muestras: 1, buenas: 0, mejorables: 0, malas: 1 });
    expect(movil.metricas.LCP).toMatchObject({ p75: 5000, mediana: 2000, muestras: 2, buenas: 1, malas: 1 });
    expect(movil.metricas.INP).toBeNull();
    expect(resumen.porDispositivo.escritorio.vistas).toBe(1);
    expect(resumen.porDispositivo.todos.vistas).toBe(3);
    expect(resumen.porDispositivo.tablet).toMatchObject({ vistas: 0, porSuperficie: [], porVersion: [] });
  });

  it('no cuenta el JS de versiones que lo medían mal, pero sí sus demás métricas', () => {
    const { movil } = resumirRendimientoWeb([
      fila('a', 'JS', 977, { version: '12.20.3' }),
      fila('a', 'LCP', 2000, { version: '12.20.3' }),
      fila('b', 'JS', 300, { version: '12.20.4' }),
      fila('c', 'JS', 310, { version: '12.21.0' }),
    ]).porDispositivo;
    expect(movil.metricas.JS).toMatchObject({ p75: 310, mediana: 300, muestras: 2 });
    expect(movil.metricas.LCP?.muestras).toBe(1);
  });

  it('ordena las versiones de la más nueva a la más vieja comparando números, no texto', () => {
    const resumen = resumirRendimientoWeb([
      fila('a', 'LCP', 3000, { version: '12.9.0' }),
      fila('b', 'LCP', 2000, { version: '12.10.0' }),
      fila('c', 'LCP', 4000, { version: '11.30.2' }),
    ], 2);
    expect(resumen.porDispositivo.movil.porVersion.map((v) => v.version)).toEqual(['12.10.0', '12.9.0']);
    expect(resumen.porDispositivo.movil.porVersion[0].p75.LCP).toBe(2000);
  });

  it('separa por pantalla con la más visitada primero', () => {
    const resumen = resumirRendimientoWeb([
      fila('a', 'LCP', 3000, { superficie: 'app' }),
      fila('b', 'LCP', 2000, { superficie: 'app' }),
      fila('c', 'LCP', 1000),
    ]);
    expect(resumen.porDispositivo.movil.porSuperficie.map((s) => [s.superficie, s.vistas])).toEqual([['app', 2], ['portada', 1]]);
  });

  it('ignora métricas que no conoce', () => {
    expect(resumirRendimientoWeb([fila('a', 'FID', 10)]).porDispositivo.todos.vistas).toBe(0);
  });
});
