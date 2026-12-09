import { describe, expect, it } from 'vitest';
import { type FilaFallo, type FilaUso, compararVersiones, resumirFallos, resumirUsoPorApp } from './resumenEventos.ts';

const uso = (usuario_id: string | null, dispositivo: string | null, version_app: string | null, ruta = '/api/x', tipo = 'actividad', veces = 1): FilaUso =>
  ({ tipo, usuario_id, dispositivo, version_app, ruta, veces });

describe('resumirUsoPorApp', () => {
  it('cuenta personas, aperturas y la última versión de cada una', () => {
    const filas = [
      // De la más nueva a la más vieja.
      uso('u1', 'android-play', '12.6.1', '/api/registrar-ultimo-acceso'),
      uso('u1', 'android-play', '12.5.0', '/api/registrar-ultimo-acceso', 'actividad', 2),
      uso('u2', 'android-play', null),
      uso('u2', 'android-play', '12.5.0'),
      uso('u3', 'app-expo', 'api-12.6.1'),
      uso('u1', 'pwa-movil', '12.6.1', '/api/registrar-ultimo-acceso'),
      uso('u4', 'web-escritorio', '12.6.0'),
      uso('u5', 'movil', '12.6.1'),
      uso(null, 'webview', null, '/api/registrar-ultimo-acceso'),
    ];
    const [play, pwa, navegador, otra] = resumirUsoPorApp(filas);
    expect(play).toEqual({
      grupo: 'play',
      personas: 3,
      aperturas: 3,
      versiones: [{ version: '12.6.1', personas: 1 }, { version: '12.5.0', personas: 1 }],
    });
    // u1 usa Play y PWA: cuenta en los dos.
    expect(pwa).toMatchObject({ personas: 1, aperturas: 1 });
    expect(navegador).toMatchObject({ personas: 1, versiones: [{ version: '12.6.0', personas: 1 }] });
    // Sin sesión no hay persona, pero la apertura cuenta. «movil» solo no se sabe si es PWA.
    expect(otra).toMatchObject({ personas: 0, aperturas: 1 });
  });

  it('ordena las versiones por uso y luego de la más nueva a la más vieja', () => {
    expect(compararVersiones('12.10.0', '12.9.3')).toBeGreaterThan(0);
    expect(compararVersiones('12.6.1-debug', '12.6.1')).toBe(0);
  });
});

describe('resumirFallos', () => {
  const fallo = (accion: string, usuario_id: string | null, creado_en: string, veces = 1, estado: number | null = 500): FilaFallo =>
    ({ origen: 'servidor', accion, ruta: `/api/${accion}`, estado, usuario_id, veces, creado_en });

  it('junta por acción y ruta, suma veces y cuenta personas distintas', () => {
    const top = resumirFallos([
      fallo('a', 'u1', '2026-12-09T20:00:00Z', 1, 503),
      fallo('b', 'u1', '2026-12-09T19:00:00Z', 5),
      fallo('a', 'u2', '2026-12-09T18:00:00Z', 3),
      fallo('a', 'u1', '2026-12-09T17:00:00Z', 1),
      fallo('c', null, '2026-12-09T16:00:00Z', 1),
    ]);
    expect(top.map((f) => [f.accion, f.veces, f.personas])).toEqual([['a', 5, 2], ['b', 5, 1], ['c', 1, 0]]);
    // El código y la hora son los de la vez más reciente.
    expect(top[0]).toMatchObject({ estado: 503, ultimo: '2026-12-09T20:00:00Z' });
  });

  it('se queda con los más repetidos', () => {
    const filas = Array.from({ length: 10 }, (_, i) => fallo(`f${i}`, null, '2026-12-09T10:00:00Z', i + 1));
    expect(resumirFallos(filas, 3).map((f) => f.accion)).toEqual(['f9', 'f8', 'f7']);
  });
});
