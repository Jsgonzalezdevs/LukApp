// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buscarFunciones } from '../lib/navegacionFunciones';
import { panelVisible } from '../lib/botWhatsapp';
import { PanelWhatsapp } from './PanelWhatsapp';

vi.mock('../data/supabase', () => ({
  obtenerSupabase: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) } }),
}));

/** Lo que contesta la API en cada ruta; se cambia dentro de cada prueba. */
let api: Record<string, { status?: number; cuerpo: unknown }>;
const llamadas = vi.fn();

beforeEach(() => {
  vi.stubEnv('VITE_WHATSAPP_NUMERO', '+57 300 123 4567');
  api = { '/api/whatsapp/vinculo': { cuerpo: { vinculo: null } } };
  llamadas.mockClear();
  vi.stubGlobal('fetch', async (url: string, opciones: RequestInit) => {
    llamadas(url, opciones.method);
    const { status = 200, cuerpo } = api[url]!;
    return new Response(JSON.stringify(cuerpo), { status });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('PanelWhatsapp', () => {
  it('conecta: pide el código, abre WhatsApp con el mensaje escrito y al volver ya sabe que quedó', async () => {
    api['/api/whatsapp/codigo'] = { cuerpo: { codigo: 'K7M2-Q9XD', minutos: 15 } };
    render(<PanelWhatsapp />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conectar mi WhatsApp' }));

    expect(await screen.findByRole('link', { name: 'Abrir WhatsApp' }))
      .toHaveAttribute('href', 'https://wa.me/573001234567?text=Conectar%20LukApp%20K7M2-Q9XD');

    api['/api/whatsapp/vinculo'] = { cuerpo: { vinculo: { conectado_en: '2026-12-23T12:00:00Z', usado_en: null } } };
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('Tu WhatsApp está conectado')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Abrir WhatsApp' })).not.toBeInTheDocument();
  });

  it('desconecta y vuelve a ofrecer la conexión', async () => {
    api['/api/whatsapp/vinculo'] = { cuerpo: { vinculo: { conectado_en: '2026-12-20T12:00:00Z', usado_en: '2026-12-23T12:00:00Z' } } };
    api['/api/whatsapp/desconectar'] = { cuerpo: { success: true } };
    render(<PanelWhatsapp />);
    fireEvent.click(await screen.findByRole('button', { name: 'Desconectar' }));
    expect(await screen.findByRole('button', { name: 'Conectar mi WhatsApp' })).toBeInTheDocument();
    expect(llamadas).toHaveBeenCalledWith('/api/whatsapp/desconectar', 'POST');
  });

  it('si la API falla lo dice y deja reintentar', async () => {
    api['/api/whatsapp/vinculo'] = { status: 500, cuerpo: { error: 'No se pudo consultar tu WhatsApp.' } };
    render(<PanelWhatsapp />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo consultar tu WhatsApp.');
    api['/api/whatsapp/vinculo'] = { cuerpo: { vinculo: null } };
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('button', { name: 'Conectar mi WhatsApp' })).toBeInTheDocument();
  });

  it('sin número configurado no se ofrece en los menús ni llama a la API', () => {
    expect(panelVisible('whatsapp')).toBe(true);
    expect(buscarFunciones('whatsapp').map((f) => f.id)).toContain('whatsapp');

    vi.stubEnv('VITE_WHATSAPP_NUMERO', '');
    expect(panelVisible('whatsapp')).toBe(false);
    expect(buscarFunciones('whatsapp').map((f) => f.id)).not.toContain('whatsapp');
    render(<PanelWhatsapp />);
    expect(screen.getByText('El bot de WhatsApp todavía no está activo.')).toBeInTheDocument();
    expect(llamadas).not.toHaveBeenCalled();
  });
});
