import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DivisionCuentasModal } from './DivisionCuentasModal';

const abrirCon = (total: string) => {
  const onAnotarMiParte = vi.fn();
  render(<DivisionCuentasModal onCerrar={vi.fn()} onAnotarMiParte={onAnotarMiParte} />);
  fireEvent.change(screen.getByPlaceholderText('Ej. 120.000'), { target: { value: total } });
  return onAnotarMiParte;
};

describe('DivisionCuentasModal', () => {
  it('reparte el total exacto: las partes no suman ni un peso de más', () => {
    // 100.000 + 10 % de propina = 110.000 entre 3. Antes salían 3 × 36.667 = 110.001.
    const onAnotarMiParte = abrirCon('100.000');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar una persona' }));

    expect(screen.getByText(/2 pagan \$36\.667 y\s+1 paga \$36\.666/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Anotar mi parte/ }));
    expect(onAnotarMiParte).toHaveBeenCalledWith(36667, expect.any(String));
  });

  it('cuando el total se divide parejo no muestra el ajuste', () => {
    abrirCon('100.000');
    expect(screen.getByRole('button', { name: /Anotar mi parte \(\$55\.000\)/ })).toBeInTheDocument();
    expect(screen.queryByText(/Para cuadrar el total/)).not.toBeInTheDocument();
  });
});
