import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuiaApp } from './GuiaApp';
import type { PasoGuia } from './pasos';

const paso = (ancla: string, extra: Partial<PasoGuia> = {}): PasoGuia => ({
  ancla, emoji: '💰', titulo: `Título ${ancla}`, texto: `Texto ${ancla}`, ...extra,
});

const pintarFotograma = () => act(() => { vi.advanceTimersByTime(20); });

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom no maqueta: sin esto todo mide cero y para la guía no existiría.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { top: 100, bottom: 140, left: 50, right: 150, width: 100, height: 40, x: 50, y: 100, toJSON: () => ({}) },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('GuiaApp', () => {
  it('señala el elemento del paso y avanza hasta cerrar', () => {
    const cerrar = vi.fn();
    render(<><b data-guia="uno" /><b data-guia="dos" /><GuiaApp pasos={[paso('uno'), paso('dos')]} onCerrar={cerrar} /></>);
    expect(screen.getByRole('dialog', { name: 'Título uno' })).toBeInTheDocument();
    expect(screen.getByText('👆')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByRole('dialog', { name: 'Título dos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }));
    expect(cerrar).toHaveBeenCalledOnce();
  });

  it('nunca sale sin señalar: si el elemento no aparece, se salta el paso', () => {
    render(<><b data-guia="dos" /><GuiaApp pasos={[paso('falta'), paso('dos')]} onCerrar={vi.fn()} /></>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1300); });
    expect(screen.getByRole('dialog', { name: 'Título dos' })).toBeInTheDocument();
  });

  it('usa el respaldo cuando falta el elemento principal', () => {
    const cerrar = vi.fn();
    render(<><b data-guia="pestana" /><GuiaApp pasos={[paso('falta', { respaldo: 'pestana' })]} onCerrar={cerrar} /></>);
    act(() => { vi.advanceTimersByTime(1300); });
    expect(screen.getByRole('dialog', { name: 'Título falta' })).toBeInTheDocument();
    expect(cerrar).not.toHaveBeenCalled();
  });

  it('tocar lo señalado hace lo suyo y además pasa al siguiente', () => {
    const alTocar = vi.fn();
    const alPasar = vi.fn();
    render(<><button data-guia="uno" onClick={alTocar}>Micrófono</button><b data-guia="dos" /><GuiaApp pasos={[paso('uno'), paso('dos')]} onCerrar={vi.fn()} onPaso={alPasar} /></>);
    fireEvent.click(screen.getByText('Micrófono'));
    expect(alTocar).toHaveBeenCalledOnce();
    expect(alPasar).toHaveBeenCalledWith(1);
    expect(screen.getByRole('dialog', { name: 'Título dos' })).toBeInTheDocument();
  });

  it('se aparta mientras otra pantalla tapa lo señalado y vuelve donde iba', () => {
    const contenido = (tapado: boolean) => (
      <><div inert={tapado ? true : undefined}><b data-guia="uno" /></div><GuiaApp pasos={[paso('uno'), paso('dos')]} onCerrar={vi.fn()} /></>
    );
    const { rerender } = render(contenido(false));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    rerender(contenido(true));
    pintarFotograma();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Dictar toma más que la espera de un elemento que falta: no debe saltárselo.
    act(() => { vi.advanceTimersByTime(5000); });
    rerender(contenido(false));
    pintarFotograma();
    expect(screen.getByRole('dialog', { name: 'Título uno' })).toBeInTheDocument();
  });

  it('sigue en el paso donde se había quedado', () => {
    render(<><b data-guia="uno" /><b data-guia="dos" /><GuiaApp pasos={[paso('uno'), paso('dos')]} pasoInicial={1} onCerrar={vi.fn()} /></>);
    expect(screen.getByRole('dialog', { name: 'Título dos' })).toBeInTheDocument();
  });
});
