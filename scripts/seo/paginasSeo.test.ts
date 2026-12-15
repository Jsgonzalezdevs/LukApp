/// <reference types="node" />
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { archivoDeRuta, htmlDePagina } from './paginasSeo.ts';
import {
  ARTICULOS_SEO,
  URL_BASE,
  interiorBlogHtml,
  llmsTxt,
  normalizarRuta,
  paginasBlog,
  sitemapXml,
} from '../../src/features/lukapp/seo/contenidoSeo.ts';
import { SeoContenido } from '../../src/features/lukapp/components/SeoContenido.tsx';

const leer = (ruta: string) => readFileSync(resolve(process.cwd(), ruta), 'utf8');
const plantilla = leer('index.html');
const contar = (texto: string, patron: RegExp) => texto.match(new RegExp(patron.source, 'g'))?.length ?? 0;

describe('páginas del blog generadas al compilar', () => {
  const paginas = paginasBlog();

  it('genera el blog y un HTML por artículo', () => {
    expect(paginas.map((p) => p.ruta)).toEqual(['/blog', ...ARTICULOS_SEO.map((a) => `/blog/${a.slug}`)]);
    expect(archivoDeRuta('/blog')).toBe('blog.html');
    expect(archivoDeRuta('/blog/calcular-4x1000')).toBe('blog/calcular-4x1000.html');
  });

  for (const pagina of paginasBlog()) {
    it(`${pagina.ruta} trae su propio título, canonical, datos y texto`, () => {
      const html = htmlDePagina(plantilla, pagina);
      const url = `${URL_BASE}${pagina.ruta}`;
      expect(html).toContain(`<title>${pagina.titulo}</title>`);
      expect(contar(html, /<link rel="canonical"/)).toBe(1);
      expect(html).toContain(`<link rel="canonical" href="${url}" />`);
      expect(html).toContain(`<meta property="og:url" content="${url}" />`);
      // Un solo bloque de datos estructurados, el de la página, que se lee como JSON.
      const bloques = [...html.matchAll(/<script type="application\/ld\+json"([^>]*)>([\s\S]*?)<\/script>/g)];
      expect(bloques).toHaveLength(1);
      expect(bloques[0]![1]).toContain(`data-seo-pagina="${pagina.ruta}"`);
      expect(JSON.parse(bloques[0]![2]!)).toEqual(pagina.datos);
      // El texto de la página está en #root, sin el hero de la portada.
      expect(html).toContain(`<div id="root"><main class="seo-pagina">${pagina.interiorHtml}</main></div>`);
      expect(html).not.toContain('<h1 id="titulo-lukapp"');
      expect(html).toContain('<body class="fin-page pagina-seo">');
    });
  }

  it('React pinta exactamente el mismo marcado que el HTML estático', () => {
    for (const articulo of [undefined, ...ARTICULOS_SEO]) {
      const html = renderToStaticMarkup(createElement(SeoContenido, { articulo }));
      expect(html).toBe(`<main class="seo-pagina">${interiorBlogHtml(articulo)}</main>`);
    }
  });

  it('reconoce el artículo aunque la URL traiga .html o barra final', () => {
    expect(normalizarRuta('/blog/calcular-4x1000.html')).toBe('/blog/calcular-4x1000');
    expect(normalizarRuta('/blog/')).toBe('/blog');
    expect(normalizarRuta('/')).toBe('/');
  });

  it('escapa el texto de los artículos', () => {
    const html = interiorBlogHtml({ ...ARTICULOS_SEO[0]!, titulo: 'A <b> & "c"' });
    expect(html).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
  });

  it('falla el build si la plantilla pierde una pieza en vez de publicar una página a medias', () => {
    expect(() => htmlDePagina(plantilla.replace('<!--raiz-fin-->', ''), paginas[1]!)).toThrow(/#root/);
  });
});

describe('sitemap y llms.txt', () => {
  it('el sitemap lista la portada, el blog y cada artículo', () => {
    const xml = sitemapXml('2026-12-14');
    expect(xml).toContain(`<loc>${URL_BASE}/</loc><lastmod>2026-12-14</lastmod>`);
    for (const pagina of paginasBlog()) expect(xml).toContain(`<loc>${URL_BASE}${pagina.ruta}</loc>`);
    expect(xml).toContain(`<loc>${URL_BASE}/eliminar-datos</loc>`);
  });

  it('robots.txt apunta al sitemap generado', () => {
    expect(leer('public/robots.txt')).toContain(`Sitemap: ${URL_BASE}/sitemap.xml`);
  });

  it('llms.txt describe las funciones que Google pasó por alto y no promete iOS', () => {
    const texto = llmsTxt();
    for (const funcion of ['por voz', 'Asesor con IA', 'Finanzas compartidas', 'extracto', '$9.900 COP']) expect(texto).toContain(funcion);
    expect(texto).toContain('no hay app de iOS');
    for (const articulo of ARTICULOS_SEO) expect(texto).toContain(`${URL_BASE}/blog/${articulo.slug}`);
  });
});

describe('vercel.json entrega el HTML de cada ruta del blog', () => {
  const vercel = JSON.parse(leer('vercel.json')) as { rewrites: { source: string; destination: string }[] };

  it('reescribe /blog y /blog/:slug a sus archivos antes de la plantilla general', () => {
    const indice = (source: string) => vercel.rewrites.findIndex((r) => r.source === source);
    expect(vercel.rewrites[indice('/blog')]?.destination).toBe('/blog.html');
    expect(vercel.rewrites[indice('/blog/:slug')]?.destination).toBe('/blog/:slug.html');
    const general = vercel.rewrites.find((r) => r.source.startsWith('/(app|'));
    expect(general?.source).not.toMatch(/\bblog\b/);
  });

  it('www.lukapp.app manda a lukapp.app solo el contenido público, no la app instalada', () => {
    // Las PWA instaladas antes del cambio de dominio viven en www: si /, /app o
    // /entrar salieran de www, abrirían con la barra del navegador.
    const conRedirects = JSON.parse(leer('vercel.json')) as { redirects: { source: string; has?: { type: string; value: string }[]; destination: string }[] };
    const desdeWww = conRedirects.redirects.filter((r) => r.has?.some((h) => h.type === 'host' && h.value === 'www.lukapp.app'));
    expect(desdeWww.map((r) => r.source).sort()).toEqual(['/blog', '/blog/:path*', '/llms.txt', '/sitemap.xml']);
    for (const r of desdeWww) expect(r.destination.startsWith(`${URL_BASE}/`)).toBe(true);
  });
});
