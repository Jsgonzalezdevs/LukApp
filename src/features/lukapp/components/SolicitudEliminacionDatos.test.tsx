// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SolicitudEliminacionDatos } from './SolicitudEliminacionDatos';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

/** El correo preparado, tal como lo recibiría quien atiende la solicitud. */
const correoPreparado = (): string => {
  fireEvent.change(screen.getByPlaceholderText('tu@correo.com'), { target: { value: 'ana@correo.com' } });
  fireEvent.submit(document.querySelector('form')!);
  return decodeURIComponent(screen.getByRole('link', { name: /abre el correo preparado/ }).getAttribute('href')!);
};

describe('SolicitudEliminacionDatos', () => {
  it('con #cuenta, el enlace declarado en Google Play, pide borrar la cuenta', () => {
    window.location.hash = '#cuenta';
    render(<SolicitudEliminacionDatos />);
    expect(screen.getByRole('radio', { name: /Mi cuenta completa/ })).toHaveProperty('checked', true);
    const correo = correoPreparado();
    expect(correo).toContain('subject=Solicitud de eliminación de cuenta — LukApp');
    expect(correo).toContain('Eliminar mi cuenta de LukApp y todos los datos asociados a ella.');
    expect(correo).not.toContain('no elimina mi cuenta');
  });

  it('sin el ancla pide borrar solo los datos y aclara que la cuenta sigue', () => {
    render(<SolicitudEliminacionDatos />);
    const correo = correoPreparado();
    expect(correo).toContain('conservar mi cuenta activa');
    expect(correo).toContain('Entiendo que esta solicitud no elimina mi cuenta.');
  });
});
