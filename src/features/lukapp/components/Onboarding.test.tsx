import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Onboarding } from './Onboarding';

const continuar = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
const escribir = (campo: string, value: string) =>
  fireEvent.change(screen.getByLabelText(campo), { target: { value } });

describe('Onboarding', () => {
  it('pide nombre y celular, explica las cuentas y no pregunta nada sobre la plata', async () => {
    const terminar = vi.fn().mockResolvedValue(true);
    render(<Onboarding onTerminar={terminar} />);

    escribir('Tu nombre', '  Ana Pérez ');
    continuar();
    await screen.findByLabelText('Tu celular');
    expect(screen.queryByText(/Bancolombia|Nequi|Cuánto tienes/)).not.toBeInTheDocument();
    escribir('Tu celular', '300 123 4567');
    continuar();

    expect(await screen.findByText(/Nunca pedimos claves/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar a LukApp' }));
    await waitFor(() => expect(terminar).toHaveBeenCalledWith({ nombre: 'Ana Pérez', telefono: '+573001234567' }));
  });

  it('trae escrito el nombre de Google, aunque llegue tarde, sin pisar lo que se escribe', () => {
    const { rerender } = render(<Onboarding onTerminar={vi.fn()} />);
    rerender(<Onboarding nombreInicial="Luis Gómez" onTerminar={vi.fn()} />);
    expect(screen.getByLabelText('Tu nombre')).toHaveValue('Luis Gómez');

    escribir('Tu nombre', '');
    expect(screen.getByLabelText('Tu nombre')).toHaveValue('');
  });

  it('no deja seguir sin nombre ni con un celular incompleto', async () => {
    render(<Onboarding onTerminar={vi.fn()} />);
    continuar();
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe tu nombre');

    escribir('Tu nombre', 'Ana');
    continuar();
    await screen.findByLabelText('Tu celular');
    escribir('Tu celular', '300 123');
    continuar();
    expect(screen.getByRole('alert')).toHaveTextContent('10 números');
  });

  it('si no se pudo guardar lo dice y conserva la pantalla', async () => {
    render(<Onboarding nombreInicial="Ana" onTerminar={vi.fn().mockResolvedValue(false)} />);
    continuar();
    await screen.findByLabelText('Tu celular');
    escribir('Tu celular', '3001234567');
    continuar();
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a LukApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
  });
});
