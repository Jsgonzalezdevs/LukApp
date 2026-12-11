import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TarjetaPremium } from './TarjetaPremium';

describe('TarjetaPremium', () => {
  it('en Normal ofrece Premium y abre sus beneficios', () => {
    const abrir = vi.fn();
    render(<TarjetaPremium esPremium={false} onAbrir={abrir} />);
    fireEvent.click(screen.getByRole('button', { name: /Saca más de LukApp con Premium/ }));
    expect(abrir).toHaveBeenCalledOnce();
  });

  it('con Premium ya no vende: lleva a lo que incluye el plan', () => {
    const abrir = vi.fn();
    render(<TarjetaPremium esPremium onAbrir={abrir} />);
    expect(screen.queryByText(/Saca más de LukApp/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tienes Premium/ }));
    expect(abrir).toHaveBeenCalledOnce();
  });
});
