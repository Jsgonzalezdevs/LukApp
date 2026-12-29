import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AsesorView } from './AsesorView';
import { LEXICO_VACIO } from '../lib/aprendizaje';
import * as supabaseData from '../data/supabase';

const pedidos: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
let falla = false;
const rutas = () => pedidos.filter(({ ruta }) => /valoracion|reportes/.test(ruta)).map(({ ruta, cuerpo }) => [ruta.replace(/.*\/api\/asesor/, ''), cuerpo.util ?? cuerpo.motivo ?? null]);

beforeEach(() => {
  pedidos.length = 0;
  falla = false;
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(supabaseData, 'obtenerSupabase').mockReturnValue({ auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } } as never);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = String(url);
    if (init?.method === 'POST') pedidos.push({ ruta, cuerpo: JSON.parse(String(init.body)) });
    const json = (datos: unknown, ok = true) => ({ ok, json: async () => datos }) as Response;
    if (ruta.endsWith('/valoracion')) return json({}, !falla);
    if (ruta.endsWith('/api/asesor/mensajes')) {
      const { rol } = JSON.parse(String(init?.body));
      return json({ ok: true, id: `guardado-${rol}` });
    }
    if (ruta.endsWith('/chat-1/mensajes')) return json({ mensajes: [
      { id: 'p', rol: 'user', texto: 'hola' },
      { id: 'a', rol: 'assistant', texto: 'Respuesta buena', util: true },
      { id: 'b', rol: 'assistant', texto: 'Respuesta mala', util: false, motivo_valoracion: 'cifras' },
      { id: 'c', rol: 'assistant', texto: 'Respuesta sin valorar', util: null },
    ] });
    if (ruta.endsWith('/api/asesor/conversaciones')) {
      return init?.method === 'POST' ? json({ conversacion: { id: 'nueva', titulo: 'x', actualizado_en: '' } }) : json({ conversaciones: [{ id: 'chat-1', titulo: 'Charla vieja', recordar: true, creado_en: '2026-12-01T00:00:00Z', actualizado_en: '2026-12-01T00:00:00Z' }] });
    }
    return json({ ok: true, ia: false, memoria: [] });
  }));
  render(<AsesorView transacciones={[]} cajitas={[]} cajitasBalances={{}} categorias={[]} lexico={LEXICO_VACIO} />);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const botones = (nombre: 'Útil' | 'No fue útil') => screen.getAllByRole('button', { name: nombre });
const marcado = (boton: HTMLElement) => boton.className.includes('ring-1');

const preguntar = async () => {
  // El saludo solo muestra sus botones cuando ya hay conversación.
  const antes = screen.queryAllByRole('button', { name: 'Útil' }).length;
  const campo = screen.getByPlaceholderText(/Pregúntale/);
  fireEvent.change(campo, { target: { value: '¿cuánto gasté este mes?' } });
  fireEvent.keyDown(campo, { key: 'Enter' });
  await waitFor(() => expect(botones('Útil').length).toBeGreaterThan(Math.max(antes, 1)), { timeout: 5000 });
};

describe('valorar en la web', () => {
  it('guarda cada toque en orden, con el id que dio el servidor', async () => {
    await preguntar();
    fireEvent.click(botones('Útil').at(-1)!);
    fireEvent.click(botones('No fue útil').at(-1)!);
    fireEvent.click(screen.getByRole('button', { name: /Cifras/ }));
    await screen.findByText(/lo vamos a revisar/);
    expect(rutas()).toEqual([
      ['/mensajes/guardado-assistant/valoracion', true],
      ['/mensajes/guardado-assistant/valoracion', false],
      ['/reportes', 'cifras'],
    ]);
    expect(pedidos.at(-1)!.cuerpo.mensajeId).toBe('guardado-assistant');
    fireEvent.click(botones('No fue útil').at(-1)!);
    await waitFor(() => expect(rutas()).toHaveLength(4));
    expect(pedidos.at(-1)!.cuerpo).toEqual({ util: null });
  });

  it('si no se guardó, desmarca y avisa', async () => {
    falla = true;
    await preguntar();
    fireEvent.click(botones('Útil').at(-1)!);
    expect(marcado(botones('Útil').at(-1)!)).toBe(true);
    await screen.findByText('No se pudo guardar tu valoración.');
    expect(marcado(botones('Útil').at(-1)!)).toBe(false);
  });

  it('el saludo no está guardado: la marca queda en pantalla y no se envía', async () => {
    await preguntar();
    fireEvent.click(botones('Útil')[0]!);
    expect(marcado(botones('Útil')[0]!)).toBe(true);
    await new Promise((listo) => setTimeout(listo, 20));
    expect(rutas()).toEqual([]);
  });

  it('al reabrir el chat siguen ahí, sin volver a preguntar el motivo', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Ver conversaciones anteriores' }));
    fireEvent.click(await screen.findByText('Charla vieja'));
    await screen.findByText('Respuesta mala');
    expect(botones('Útil').map(marcado)).toEqual([true, false, false]);
    expect(botones('No fue útil').map(marcado)).toEqual([false, true, false]);
    expect(screen.queryByText('¿Qué pasó con esta respuesta?')).toBeNull();
    expect(within(document.body).getByText(/lo vamos a revisar/)).toBeTruthy();
  });
});
