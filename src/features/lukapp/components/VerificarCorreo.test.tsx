import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VerificarCorreo } from './VerificarCorreo';
import type { ResultadoCodigo } from '../data/useSesion';

const montar = (onVerificar: (codigo: string) => Promise<ResultadoCodigo>) => {
  const props = {
    correo: 'ana@correo.com',
    onVerificar: vi.fn(onVerificar),
    onReenviar: vi.fn(async () => null),
    onContinuar: vi.fn(),
    onIrAEntrar: vi.fn(),
  };
  render(<VerificarCorreo {...props} />);
  const campo = screen.getByLabelText('Código de verificación de 6 dígitos') as HTMLInputElement;
  return { props, campo };
};

describe('VerificarCorreo', () => {
  it('ofrece el autocompletado de códigos del sistema', () => {
    const { campo } = montar(async () => ({ ok: true }));

    expect(campo.getAttribute('autocomplete')).toBe('one-time-code');
    expect(campo.getAttribute('inputmode')).toBe('numeric');
  });

  it('comprueba solo al completar los seis dígitos y descarta lo que no es número', async () => {
    const { props, campo } = montar(async () => ({ ok: true }));

    fireEvent.change(campo, { target: { value: '482' } });
    expect(props.onVerificar).not.toHaveBeenCalled();

    // Así llega un código pegado desde el correo.
    fireEvent.change(campo, { target: { value: '482-916' } });
    expect(props.onVerificar).toHaveBeenCalledWith('482916');
  });

  it('al acertar muestra el éxito y deja entrar', async () => {
    const { props, campo } = montar(async () => ({ ok: true }));

    fireEvent.change(campo, { target: { value: '482916' } });
    const entrar = await screen.findByRole('button', { name: /Entrar a LukApp/ });
    // El título cambia cuando termina de salir el anterior.
    expect(await screen.findByRole('heading', { name: '¡Correo verificado!' })).toBeTruthy();
    // Las ayudas para escribir el código se van: ya no hay nada que pegar ni reenviar.
    expect(screen.queryByRole('button', { name: /Abriste el enlace/ })).toBeNull();
    expect(screen.queryByText('Comprobando…')).toBeNull();

    fireEvent.click(entrar);
    expect(props.onContinuar).toHaveBeenCalled();
  });

  it('con un código equivocado lo muestra tachado y vacía las casillas', async () => {
    const { campo } = montar(async () => ({
      ok: false,
      motivo: 'codigo',
      mensaje: 'Ese código no coincide o ya venció.',
    }));

    fireEvent.change(campo, { target: { value: '482917' } });

    const aviso = await screen.findByText(/no coincide o ya venció/);
    expect(aviso.querySelector('s')?.textContent).toBe('482 917');
    await waitFor(() => expect(campo.value).toBe(''), { timeout: 3000 });
    expect(campo.readOnly).toBe(false);
  });

  it('con un fallo de red muestra el mensaje tal cual, sin tachar', async () => {
    const { campo } = montar(async () => ({
      ok: false,
      motivo: 'otro',
      mensaje: 'No hay conexión con el servidor.',
    }));

    fireEvent.change(campo, { target: { value: '482917' } });

    const aviso = await screen.findByText('No hay conexión con el servidor.');
    expect(aviso.querySelector('s')).toBeNull();
  });

  it('quien confirmó con el enlace puede ir a entrar', () => {
    const { props } = montar(async () => ({ ok: true }));

    fireEvent.click(screen.getByRole('button', { name: /Abriste el enlace del correo/ }));
    expect(props.onIrAEntrar).toHaveBeenCalled();
  });
});
