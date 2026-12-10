import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Almacen } from '../data/useAlmacen';
import { AvisosEstado } from './AvisosEstado';

const almacenCon = (cambios: Partial<Almacen>): Almacen => ({
  persistente: true,
  error: null,
  descartarError: vi.fn(),
  cambiosPendientes: 0,
  cambioAtascado: null,
  descartarCambioAtascado: vi.fn().mockResolvedValue(undefined),
  ...cambios,
}) as unknown as Almacen;

describe('AvisosEstado — cambio atascado', () => {
  const atascado = { descripcion: 'Guardar «Almuerzo» por $20.000', error: 'El monto debe ser mayor que cero.', intentos: 3 };

  it('dice qué cambio es, por qué falla y cuántos esperan detrás', () => {
    render(<AvisosEstado enLinea almacen={almacenCon({ cambiosPendientes: 3, cambioAtascado: atascado })} />);
    expect(screen.getByText('No pudimos subir un cambio')).toBeInTheDocument();
    expect(screen.getByText(/Guardar «Almuerzo» por \$20\.000\. El servidor lo rechazó 3 veces/)).toBeInTheDocument();
    expect(screen.getByText(/los 2 cambios que hiciste después tampoco suben/)).toBeInTheDocument();
    expect(screen.queryByText(/cambios sin subir/)).not.toBeInTheDocument();
  });

  it('pide confirmación antes de descartarlo', async () => {
    const almacen = almacenCon({ cambiosPendientes: 1, cambioAtascado: atascado });
    render(<AvisosEstado enLinea almacen={almacen} />);

    fireEvent.click(screen.getByRole('button', { name: 'Descartar este cambio' }));
    expect(almacen.descartarCambioAtascado).not.toHaveBeenCalled();
    expect(screen.getByText(/No se puede deshacer/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sí, descartarlo' }));
    await waitFor(() => expect(almacen.descartarCambioAtascado).toHaveBeenCalledTimes(1));
  });

  it('con señal no promete que se subirá «cuando vuelva la conexión»', () => {
    render(<AvisosEstado enLinea almacen={almacenCon({ cambiosPendientes: 2 })} />);
    expect(screen.getByText(/Estamos intentando subirlos de nuevo/)).toBeInTheDocument();
    expect(screen.queryByText(/cuando vuelva la conexión/)).not.toBeInTheDocument();
  });
});
