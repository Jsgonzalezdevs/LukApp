import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLAVE_NOMBRE_PERSONA, CLAVE_TELEFONO } from '../../../lib/datosPersonales';

const auth = vi.hoisted(() => ({ getSession: vi.fn(), updateUser: vi.fn() }));
vi.mock('../data/supabase', () => ({ obtenerSupabase: () => ({ auth }) }));

import { MisDatos } from './MisDatos';

describe('MisDatos', () => {
  beforeEach(() => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { user_metadata: { full_name: 'Ana Pérez' } } } } });
    auth.updateUser.mockReset().mockResolvedValue({ error: null });
  });

  const completar = async (celular: string) => {
    render(<MisDatos />);
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Completar datos' }));
    fireEvent.change(screen.getByLabelText('Celular'), { target: { value: celular } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }));
  };

  it('muestra el nombre de Google y deja completar el celular', async () => {
    await completar('300 123 4567');
    expect(await screen.findByText('300 123 4567')).toBeInTheDocument();
    expect(auth.updateUser).toHaveBeenCalledWith({
      data: { [CLAVE_NOMBRE_PERSONA]: 'Ana Pérez', [CLAVE_TELEFONO]: '+573001234567' },
    });
  });

  it('no da por guardado lo que el servidor rechazó', async () => {
    auth.updateUser.mockResolvedValue({ error: { message: 'x' } });
    await completar('3001234567');
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(screen.getByLabelText('Celular')).toHaveValue('3001234567');
  });
});
