import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { describirCambio } from './describirCambio';

const movimiento = (description: string, amountCop: number) => ({ description, amountCop }) as Transaction;

describe('describirCambio', () => {
  it('nombra el movimiento con su descripción y su monto', () => {
    expect(describirCambio('guardarTransacciones', [[movimiento('Almuerzo', 20000)]])).toBe('Guardar «Almuerzo» por $20.000');
    expect(describirCambio('aplicarCambios', [{ guardar: { transacciones: [movimiento('Arriendo', 1200000)] } }]))
      .toBe('Guardar «Arriendo» por $1.200.000');
  });

  it('resume varios movimientos y reconoce una restauración', () => {
    expect(describirCambio('guardarTransacciones', [[movimiento('a', 1), movimiento('b', 2)]])).toBe('Guardar 2 movimientos');
    expect(describirCambio('aplicarCambios', [{ reemplazar: {} }])).toBe('Restaurar un respaldo');
  });

  it('no se rompe con datos raros de una versión vieja de la cola', () => {
    expect(describirCambio('guardarTransacciones', [null])).toBe('Guardar movimientos');
    expect(describirCambio('aplicarCambios', [])).toBe('Guardar varios cambios a la vez');
    expect(describirCambio('borrarMeta', ['x'])).toBe('Borrar una meta');
  });
});
