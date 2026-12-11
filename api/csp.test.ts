import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { leerReportesCsp, sinConsulta } from './csp';

const peticion = (cuerpo: unknown, tipo = 'application/csp-report', metodo = 'POST') =>
  new Request('https://lukapp.app/api/csp', {
    method: metodo,
    headers: { 'content-type': tipo },
    ...(metodo === 'POST' ? { body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) } : {}),
  });

const REPORTE_URI = {
  'csp-report': {
    'document-uri': 'https://mi.lukapp.app/entrar?code=secreto-de-sesion',
    'violated-directive': 'script-src-elem',
    'effective-directive': 'script-src-elem',
    'blocked-uri': 'https://cdn.ejemplo.com/rastreador.js?id=123',
    'source-file': 'https://mi.lukapp.app/assets/index-abc.js',
    'line-number': 12,
  },
};

describe('reportes de la política de contenido', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lee el formato de report-uri sin guardar la consulta de las URL', () => {
    expect(leerReportesCsp(REPORTE_URI)).toEqual([{
      directiva: 'script-src-elem',
      bloqueado: 'https://cdn.ejemplo.com/rastreador.js',
      pagina: 'https://mi.lukapp.app/entrar',
      archivo: 'https://mi.lukapp.app/assets/index-abc.js',
      linea: 12,
    }]);
  });

  it('lee el formato de Reporting API e ignora lo que no es de CSP', () => {
    const reportes = leerReportesCsp([
      { type: 'deprecation', body: { id: 'x' } },
      { type: 'csp-violation', body: { documentURL: 'https://lukapp.app/', effectiveDirective: 'connect-src', blockedURL: 'wss://otro.example/x' } },
    ]);
    expect(reportes).toEqual([{ directiva: 'connect-src', bloqueado: 'wss://otro.example/x', pagina: 'https://lukapp.app/', archivo: null, linea: null }]);
  });

  it('deja pasar las palabras del navegador y resume data: y blob:', () => {
    expect(sinConsulta('inline')).toBe('inline');
    expect(sinConsulta('eval')).toBe('eval');
    expect(sinConsulta('data:image/png;base64,AAAA')).toBe('data:');
    expect(sinConsulta('blob:https://lukapp.app/123')).toBe('blob:');
  });

  it('anota en el log y no le cuenta nada a quien llama', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const respuesta = await handler(peticion(REPORTE_URI));
    expect(respuesta.status).toBe(204);
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(String(aviso.mock.calls[0]?.[1])).not.toContain('secreto-de-sesion');
  });

  it('descarta lo que no es un reporte o es demasiado grande', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await handler(peticion('no es json'))).status).toBe(204);
    expect((await handler(peticion({ 'csp-report': { 'blocked-uri': 'x'.repeat(9000) } }))).status).toBe(204);
    expect((await handler(peticion(null, '', 'GET'))).status).toBe(405);
    expect(aviso).not.toHaveBeenCalled();
  });
});
