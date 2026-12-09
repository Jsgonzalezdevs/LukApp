import { describe, expect, it } from 'vitest';
import { type LlaveAtajo, llavesRevocadasEnUso } from './llavesAtajo';

const llave = (id: string, revocada_en: string | null, usada_en: string | null): LlaveAtajo => ({
  id, pista: id, etiqueta: 'Mi iPhone', creada_en: '2026-11-01T00:00:00Z', usada_en, revocada_en,
});

describe('llavesRevocadasEnUso', () => {
  const ahora = new Date('2026-12-09T18:00:00Z');

  it('avisa de las revocadas que un atajo siguió usando, la más reciente primero', () => {
    const llaves = [
      llave('viva', null, '2026-12-09T17:00:00Z'),
      llave('quieta', '2026-12-01T00:00:00Z', '2026-11-30T00:00:00Z'),
      llave('sinUso', '2026-12-01T00:00:00Z', null),
      llave('vieja', '2026-12-01T00:00:00Z', '2026-12-05T00:00:00Z'),
      llave('hoy', '2026-12-01T00:00:00Z', '2026-12-09T17:45:00Z'),
    ];
    expect(llavesRevocadasEnUso(llaves, ahora).map((l) => l.id)).toEqual(['hoy', 'vieja']);
  });

  it('un intento de hace más de 30 días ya no se avisa', () => {
    expect(llavesRevocadasEnUso([llave('lejos', '2026-10-01T00:00:00Z', '2026-11-01T00:00:00Z')], ahora)).toEqual([]);
  });
});
