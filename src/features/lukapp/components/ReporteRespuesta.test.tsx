import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AsesorView } from './AsesorView';
import { LEXICO_VACIO } from '../lib/aprendizaje';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const abrir = async (okReporte: boolean) => {
  Element.prototype.scrollIntoView = vi.fn();
  const pedidos: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/api/asesor/reportes')) {
      pedidos.push(JSON.parse(String(init?.body)));
      return { ok: okReporte, json: async () => ({}) } as Response;
    }
    return { ok: true, json: async () => ({ ok: true, ia: false }) } as Response;
  }));
  render(<AsesorView transacciones={[]} cajitas={[]} cajitasBalances={{}} categorias={[]} lexico={LEXICO_VACIO} />);
  const campo = screen.getByPlaceholderText(/Pregúntale/);
  fireEvent.change(campo, { target: { value: 'dame un resumen de mis gastos' } });
  fireEvent.keyDown(campo, { key: 'Enter' });
  // El saludo de Luki también tiene 👎: se espera a que haya otra respuesta debajo.
  const antes = screen.queryAllByRole('button', { name: 'No fue útil' }).length;
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'No fue útil' }).length).toBeGreaterThan(antes), { timeout: 5000 });
  const botones = screen.getAllByRole('button', { name: 'No fue útil' });
  fireEvent.click(botones[botones.length - 1]!);
  return pedidos;
};

describe('el 👎 de Luki', () => {
  it('no envía nada hasta elegir el motivo, y luego confirma', async () => {
    const pedidos = await abrir(true);
    expect(screen.getByText('¿Qué pasó con esta respuesta?')).toBeTruthy();
    expect(pedidos).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /Ofensiva/ }));
    await screen.findByText(/lo vamos a revisar/);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({ motivo: 'ofensiva', pregunta: 'dame un resumen de mis gastos' });
    expect(String(pedidos[0]!.respuesta).length).toBeGreaterThan(0);
  });

  it('si no llegó, lo dice y deja reintentar', async () => {
    const pedidos = await abrir(false);
    fireEvent.click(screen.getByRole('button', { name: /Cifras/ }));
    await screen.findByRole('alert');
    await waitFor(() => expect(screen.getByRole('button', { name: /Cifras/ })).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByRole('button', { name: /Cifras/ }));
    await waitFor(() => expect(pedidos).toHaveLength(2));
  });
});
