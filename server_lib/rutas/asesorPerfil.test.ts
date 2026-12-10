import { describe, expect, it } from 'vitest';
import type { ClienteAdmin } from '../nucleo.ts';
import { leerTodasLasFilas } from './asesor.ts';

/**
 * Un Supabase de mentira que, como PostgREST, nunca devuelve más de `tope`
 * filas por respuesta aunque se le pidan más.
 */
const clienteCon = (filas: Record<string, unknown>[], tope: number) => {
  const pedidos: string[] = [];
  const cliente = {
    from: (tabla: string) => {
      const consulta = {
        select: () => consulta,
        eq: () => consulta,
        order: (columna: string) => {
          pedidos.push(`${tabla} por ${columna}`);
          return consulta;
        },
        range: async (desde: number, hasta: number) => ({
          data: filas.slice(desde, Math.min(hasta + 1, desde + tope)),
          error: null,
          count: filas.length,
        }),
      };
      return consulta;
    },
  } as unknown as ClienteAdmin;
  return { cliente, pedidos };
};

const historial = (cantidad: number) => Array.from({ length: cantidad }, (_, i) => ({ id: `t${i}` }));

describe('leerTodasLasFilas', () => {
  it('trae todo el historial aunque pase de mil movimientos', async () => {
    const { cliente } = clienteCon(historial(2_345), 1_000);
    const filas = await leerTodasLasFilas(cliente, 'transacciones', 'u1');
    expect(filas).toHaveLength(2_345);
    expect(filas.at(-1)).toEqual({ id: 't2344' });
  });

  it('no se queda corto si el servidor devuelve páginas más pequeñas que las pedidas', async () => {
    const { cliente } = clienteCon(historial(1_500), 400);
    expect(await leerTodasLasFilas(cliente, 'transacciones', 'u1')).toHaveLength(1_500);
  });

  it('ordena por la llave de cada tabla para no repetir ni saltarse filas entre páginas', async () => {
    const { cliente, pedidos } = clienteCon(historial(3), 1_000);
    await leerTodasLasFilas(cliente, 'presupuestos', 'u1', 'categoria');
    expect(pedidos).toEqual(['presupuestos por categoria']);
  });
});
