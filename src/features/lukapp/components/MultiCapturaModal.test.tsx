import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MultiCapturaModal } from './MultiCapturaModal';
import { parseMultipleTransactions } from '../lib/parseMultipleTransactions';
import type { Cajita } from '../data/modelos';

const cuentas = [{ id: 'nequi', nombre: 'Nequi' }];
const cajitas = cuentas.map((c) => ({ ...c, tipo: 'cuenta', archivedAt: null })) as unknown as Cajita[];

describe('MultiCapturaModal — lo que me pediste', () => {
  it('cuenta, movimiento por movimiento, qué órdenes se cumplieron', () => {
    const lista = parseMultipleTransactions('almuerzo 25 mil y taxi 12 mil, el segundo en transporte y los dos de nequi', cuentas);
    render(<MultiCapturaModal parsedList={lista} cajitas={cajitas} onSaveAll={() => {}} onCancel={() => {}} />);
    const grupos = screen.getAllByRole('list', { name: 'Lo que me pediste' });
    expect(grupos).toHaveLength(2);
    expect(within(grupos[0]).getByText('Como pediste: cuenta')).toBeInTheDocument();
    expect(within(grupos[1]).getByText('Como pediste: categoría y cuenta')).toBeInTheDocument();
  });

  it('sin órdenes no muestra nada de más', () => {
    const lista = parseMultipleTransactions('almuerzo 25 mil y taxi 12 mil', cuentas);
    render(<MultiCapturaModal parsedList={lista} cajitas={cajitas} onSaveAll={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole('list', { name: 'Lo que me pediste' })).not.toBeInTheDocument();
  });
});
