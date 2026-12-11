/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const raiz = process.cwd();
const leer = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');

type Cabecera = { key: string; value: string };
const vercel = JSON.parse(leer('vercel.json')) as { headers: { source: string; headers: Cabecera[] }[] };
const html = leer('index.html');

const politica = vercel.headers
  .flatMap((grupo) => grupo.headers)
  .find((cabecera) => cabecera.key.startsWith('Content-Security-Policy') && cabecera.value.includes('script-src'))
  ?.value ?? '';
const directiva = (nombre: string) =>
  politica.split(';').map((parte) => parte.trim()).find((parte) => parte.startsWith(`${nombre} `)) ?? '';

/** Los scripts en línea que el navegador ejecuta; los ld+json son datos y no cuentan. */
const scriptsEnLinea = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
  .filter(([, atributos]) => !atributos!.includes('application/ld+json'))
  .map(([, , cuerpo]) => `'sha256-${createHash('sha256').update(cuerpo!).digest('base64')}'`);

describe('política de contenido (CSP)', () => {
  it('permite cada script en línea de index.html por su huella', () => {
    // Si esto falla, cambiaste un <script> de index.html: copia la huella
    // nueva a script-src en vercel.json y quita la vieja.
    expect(scriptsEnLinea.length).toBeGreaterThan(0);
    for (const huella of scriptsEnLinea) expect(directiva('script-src')).toContain(huella);
  });

  it('no guarda huellas de scripts que ya no existen', () => {
    const declaradas = directiva('script-src').match(/'sha256-[^']+'/g) ?? [];
    expect([...declaradas].sort()).toEqual([...scriptsEnLinea].sort());
  });

  it('deja hablar a la app con su API de producción', () => {
    const urlApi = leer('src/lib/api.ts').match(/URL_API_PRODUCCION = '([^']+)'/)?.[1];
    expect(urlApi).toBeTruthy();
    expect(directiva('connect-src')).toContain(urlApi!);
  });

  it('manda los reportes a una función que existe', () => {
    expect(directiva('report-uri')).toBe('report-uri /api/csp');
    expect(existsSync(resolve(raiz, 'api/csp.ts'))).toBe(true);
  });

  it('nunca permite scripts en línea sin huella ni eval', () => {
    expect(directiva('script-src')).not.toContain("'unsafe-inline'");
    expect(directiva('script-src')).not.toContain("'unsafe-eval'");
  });
});
