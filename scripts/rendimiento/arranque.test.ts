import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODULOS_DE_ARRANQUE, calcularPrecargas, escribirPrecargas, htmlDeLaApp, leerPrecargas, type Precargas } from './arranque.ts';
import { archivoDeModulo, type ArchivoDelBundle, type Bundle } from './grafo.ts';

const plantilla = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

const chunk = (fileName: string, extra: Partial<ArchivoDelBundle> = {}): ArchivoDelBundle => ({ type: 'chunk', fileName, code: '', imports: [], ...extra });
const deModulo = (fileName: string, modulo: string, extra: Partial<ArchivoDelBundle> = {}) =>
  chunk(fileName, { facadeModuleId: `/repo/${modulo}`, moduleIds: [`/repo/${modulo}`], ...extra });

const bundle: Bundle = Object.fromEntries([
  chunk('assets/index.js', { isEntry: true, facadeModuleId: '/repo/index.html', imports: ['assets/comun.js'] }),
  chunk('assets/comun.js'),
  chunk('assets/react.js'),
  deModulo('assets/montar.js', 'src/arranque/montar.tsx', { imports: ['assets/react.js', 'assets/comun.js'], viteMetadata: { importedCss: new Set(['assets/montar.css']) } }),
  deModulo('assets/portada.js', 'src/arranque/PaginaPortada.tsx', { imports: ['assets/react.js'], viteMetadata: { importedCss: new Set(['assets/portada.css']) } }),
  deModulo('assets/app.js', 'src/apps-dashboard/AppsRoot.tsx', { imports: ['assets/supabase.js'] }),
  chunk('assets/supabase.js'),
  deModulo('assets/acceso.js', 'src/features/lukapp/components/LoginPanel.tsx'),
  deModulo('assets/panel.js', 'src/features/lukapp/LukAppApp.tsx'),
  deModulo('assets/legal.js', 'src/arranque/PaginaLegal.tsx'),
  // Un módulo que quedó dentro de un bloque compartido también se encuentra.
  chunk('assets/varios.js', { moduleIds: ['/repo/src/features/lukapp/components/SolicitudEliminacionDatos.tsx'] }),
].map((archivo) => [archivo.fileName, archivo]));

describe('lista de precargas', () => {
  const precargas = calcularPrecargas(bundle);

  it('trae de una vez todo lo que cada pantalla importa, con las hojas primero', () => {
    expect(precargas.portada).toEqual(['/assets/montar.css', '/assets/portada.css', '/assets/montar.js', '/assets/react.js', '/assets/portada.js']);
    expect(precargas.panel).toEqual(['/assets/montar.css', '/assets/montar.js', '/assets/react.js', '/assets/app.js', '/assets/supabase.js', '/assets/panel.js']);
    expect(precargas['eliminar-datos']).toContain('/assets/varios.js');
  });

  it('no repite la entrada, que el HTML ya enlaza, ni mezcla pantallas', () => {
    for (const lista of Object.values(precargas)) {
      expect(lista).not.toContain('/assets/index.js');
      expect(lista).not.toContain('/assets/comun.js');
      expect(new Set(lista).size).toBe(lista.length);
    }
    expect(precargas.panel.join()).not.toMatch(/portada|acceso/);
    expect(precargas.portada.join()).not.toMatch(/supabase|app\.js/);
  });

  it('falla el build si un módulo se movió, en vez de publicar una lista incompleta', () => {
    expect(() => archivoDeModulo(bundle, 'src/otro/Lugar.tsx')).toThrow(/arranque\.ts/);
  });

  it('cada módulo de la lista existe y es el que monta el arranque', () => {
    const montar = readFileSync(resolve(process.cwd(), 'src/arranque/montar.tsx'), 'utf8');
    for (const modulo of new Set(Object.values(MODULOS_DE_ARRANQUE).flat())) {
      expect(() => readFileSync(resolve(process.cwd(), modulo))).not.toThrow();
      if (modulo.endsWith('montar.tsx')) continue;
      expect(montar).toContain(`/${modulo.split('/').pop()!.replace('.tsx', '')}')`);
    }
  });
});

describe('app.html', () => {
  const precargas: Precargas = { portada: ['/assets/portada.js'], acceso: ['/assets/acceso.js'], panel: ['/assets/panel.js'], legal: ['/assets/legal.js'], 'eliminar-datos': [] };
  const html = htmlDeLaApp(escribirPrecargas(plantilla, precargas));

  it('es la plantilla sin la portada adentro', () => {
    expect(html).toContain('<html lang="es" class="fin-html es-app">');
    expect(html).toMatch(/<div id="root"><div class="arranque"/);
    expect(html).not.toMatch(/titulo-lukapp|seo-shell"|application\/ld\+json|data-bloque="portada"/);
    expect(html.length).toBeLessThan(plantilla.length / 3);
  });

  it('no se indexa ni se declara copia de la portada', () => {
    expect(html).toContain('<meta name="robots" content="noindex, nofollow, noarchive" />');
    expect(html).not.toMatch(/rel="canonical"|name="googlebot"/);
  });

  it('solo nombra archivos de la app, que son los que guarda el service worker', () => {
    expect(leerPrecargas(html)).toEqual({ acceso: precargas.acceso, panel: precargas.panel });
    expect(html).not.toContain('/assets/portada.js');
    // La lista va antes del script que la lee.
    expect(html.indexOf('id="precargas"')).toBeLessThan(html.indexOf('data-bloque="arranque"'));
  });

  it('avisa si a la plantilla le falta una pieza', () => {
    expect(() => escribirPrecargas(plantilla.replace('<!--precargas-->', ''), precargas)).toThrow(/precargas/);
    expect(() => htmlDeLaApp(escribirPrecargas(plantilla.replace('<!--espera-inicio-->', ''), precargas))).toThrow(/espera/);
  });
});

describe('index.html decide la portada o la app antes de pintar', () => {
  const guion = /<script data-bloque="arranque">([\s\S]*?)<\/script>/.exec(plantilla)![1]!;

  /** Corre el script con un navegador mínimo y dice qué mostró y qué pidió. */
  const abrir = (hostname: string, pathname: string, { instalada = false, sesion = false } = {}) => {
    const clases = new Set<string>();
    const pedidos: { rel: string; href: string; as?: string }[] = [];
    const localStorage: Record<string, string> = sesion ? { 'sb-abc-auth-token': '{}' } : { 'finanzas:tema': 'claro' };
    const lista = { portada: ['/p.css', '/p.js'], acceso: ['/a.js'], panel: ['/n.js'] };
    const document = {
      documentElement: { classList: { add: (c: string) => clases.add(c) } },
      getElementById: () => ({ textContent: JSON.stringify(lista) }),
      createElement: () => ({}),
      head: { appendChild: (enlace: { rel: string; href: string }) => pedidos.push(enlace) },
    };
    const matchMedia = () => ({ matches: instalada });
    new Function('window', 'location', 'navigator', 'document', 'localStorage', 'matchMedia', guion)(
      { matchMedia }, { hostname, pathname }, {}, document, localStorage, matchMedia,
    );
    return { app: clases.has('es-app'), pide: pedidos.map((p) => p.href), pedidos };
  };

  it('en lukapp.app muestra la portada y pide solo lo suyo', () => {
    const { app, pide, pedidos } = abrir('lukapp.app', '/');
    expect(app).toBe(false);
    expect(pide).toEqual(['/p.css', '/p.js']);
    expect(pedidos.map((p) => `${p.rel} ${p.as ?? ''}`.trim())).toEqual(['preload style', 'modulepreload']);
  });

  it('en mi.lukapp.app, instalada o en cualquier otra ruta, abre la app', () => {
    expect(abrir('mi.lukapp.app', '/')).toMatchObject({ app: true, pide: ['/a.js'] });
    expect(abrir('www.lukapp.app', '/', { instalada: true })).toMatchObject({ app: true, pide: ['/a.js'] });
    expect(abrir('lukapp.app', '/dinero')).toMatchObject({ app: true, pide: ['/a.js'] });
  });

  it('con una sesión guardada adelanta el panel y no el acceso', () => {
    expect(abrir('mi.lukapp.app', '/', { sesion: true }).pide).toEqual(['/n.js']);
  });
});
