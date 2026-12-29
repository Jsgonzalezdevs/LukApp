import { describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '../nucleo.ts';
import { contarResumen } from './superadmin.ts';

describe('contarResumen', () => {
  it('solo pide conteos y deja en null la cifra que falla sin tumbar las demás', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const opciones: unknown[] = [];
    const cliente = {
      from: (tabla: string) => {
        const respuesta = tabla === 'visitas'
          ? { count: null, error: { message: 'no existe' } }
          : { count: 7, error: null };
        const consulta: Record<string, unknown> = {
          select: (_: string, o: unknown) => { opciones.push(o); return consulta; },
          then: (ok: (r: unknown) => unknown) => Promise.resolve(respuesta).then(ok),
        };
        for (const filtro of ['eq', 'gte', 'gt', 'lt', 'lte']) consulta[filtro] = () => consulta;
        return consulta;
      },
    } as unknown as ClienteAdmin;

    const cifras = await contarResumen(cliente, Date.parse('2026-12-29T15:00:00Z'));
    expect(cifras).toEqual({
      movimientosTotal: 7, movimientos30: 7, movimientosAntes: 7, premium: 7, premiumCortesia: 7,
      consultasIA30: 7, visitas30: null, fallos24h: 7,
    });
    expect(opciones).toHaveLength(8);
    expect(opciones.every((o) => (o as { head?: boolean }).head === true)).toBe(true);
    vi.restoreAllMocks();
  });
});
