import { describe, expect, it } from 'vitest';
import type { ClienteAdmin } from '../nucleo.ts';
import { TAMANO_PAGINA_VISITAS, leerVisitasDesde } from './superadmin.ts';

// Simula PostgREST: corta cada respuesta en 1.000 filas, como Supabase.
const clienteFalso = (total: number) => {
  const filas = Array.from({ length: total }, (_, i) => ({
    creado_en: '2026-12-09T10:00:00Z',
    visitante: `v${i % 37}`,
  }));
  const rangos: Array<[number, number]> = [];
  const consulta = {
    select: () => consulta,
    gte: () => consulta,
    order: () => consulta,
    range: async (a: number, b: number) => {
      rangos.push([a, b]);
      return { data: filas.slice(a, Math.min(b + 1, a + 1000)), error: null };
    },
  };
  return { cliente: { from: () => consulta } as unknown as ClienteAdmin, rangos };
};

describe('leerVisitasDesde', () => {
  it('no se queda en 1.000 filas cuando hay más tráfico', async () => {
    const { cliente, rangos } = clienteFalso(2537);
    const { data, error } = await leerVisitasDesde(cliente, 'visitante,creado_en', '2026-09-11T00:00:00-05:00');
    expect(error).toBeNull();
    expect(data).toHaveLength(2537);
    expect(rangos).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('pide una página extra vacía cuando el total es múltiplo exacto', async () => {
    const { cliente, rangos } = clienteFalso(TAMANO_PAGINA_VISITAS * 2);
    const { data } = await leerVisitasDesde(cliente, 'visitante,creado_en', 'x');
    expect(data).toHaveLength(2000);
    expect(rangos).toHaveLength(3);
  });
});
