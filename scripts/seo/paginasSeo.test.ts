/// <reference types="node" />
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { archivoDeRuta, estilosDeContenido, htmlDePagina } from './paginasSeo.ts';
import { escribirPrecargas, type Precargas } from '../rendimiento/arranque.ts';
import {
  ARTICULOS_SEO,
  URL_BASE,
  interiorBlogHtml,
  llmsTxt,
  marcoHtml,
  normalizarRuta,
  PREGUNTAS_PORTADA,
  PLANES_PUBLICOS,
  paginasBlog,
  paginasLegales,
  PAGINAS_PRODUCTO,
  rutaArticulo,
  sitemapXml,
} from '../../src/features/lukapp/seo/contenidoSeo.ts';
import { SeoContenido } from '../../src/features/lukapp/components/SeoContenido.tsx';
import { RUTAS_PRODUCTO } from '../../src/features/lukapp/seo/rutasProducto.ts';
import { PlanesYPreguntas } from '../../src/features/lukapp/components/landing/PlanesYPreguntas.tsx';

const leer = (ruta: string) => readFileSync(resolve(process.cwd(), ruta), 'utf8');
const plantilla = leer('index.html');
const contar = (texto: string, patron: RegExp) => texto.match(new RegExp(patron.source, 'g'))?.length ?? 0;

describe('páginas del blog generadas al compilar', () => {
  const paginas = paginasBlog();

  it('genera el blog, un HTML por artículo y las páginas de producto', () => {
    expect(paginas.map((p) => p.ruta)).toEqual(['/blog', ...ARTICULOS_SEO.map((a) => `/blog/${a.slug}`), ...RUTAS_PRODUCTO]);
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
      expect(html).toContain(`<div id="root">${marcoHtml(pagina.interiorHtml)}</div>`);
      expect(html).not.toContain('<h1 id="titulo-lukapp"');
      expect(html).toContain('<body class="fin-page pagina-seo">');
    });
  }

  it('React pinta exactamente el mismo marcado que el HTML estático', () => {
    for (const articulo of [undefined, ...ARTICULOS_SEO]) {
      const html = renderToStaticMarkup(createElement(SeoContenido, { articulo }));
      expect(html).toBe(`<div>${marcoHtml(interiorBlogHtml(articulo))}</div>`);
    }
  });

  it('sale terminada: con sus estilos adentro y sin nada que descargar de la app', () => {
    const conPrecargas = escribirPrecargas(plantilla, { portada: ['/assets/portada.js'], acceso: [], panel: [], legal: ['/assets/legal.js', '/assets/legal.css'], 'eliminar-datos': [] } satisfies Precargas);
    const html = htmlDePagina(conPrecargas, paginas[1]!);
    expect(html).toContain(`<style data-bloque="contenido">${estilosDeContenido()}</style>`);
    expect(html).not.toMatch(/precargas|data-bloque="(arranque|portada)"|\/assets\/|rel="(modulepreload|stylesheet)"/);
    // main.tsx reconoce por esta clase que no tiene que montar React.
    expect(leer('src/main.tsx')).toContain("document.body.classList.contains('pagina-seo')");

    const legal = htmlDePagina(conPrecargas, paginasLegales()[0]!);
    expect(legal).toContain('<link rel="modulepreload" crossorigin href="/assets/legal.js">');
    expect(legal).toContain('<link rel="preload" as="style" crossorigin href="/assets/legal.css">');
  });

  it('muestra la fecha de cada guía y deja a mano cómo probar LukApp', () => {
    for (const articulo of ARTICULOS_SEO) {
      expect(interiorBlogHtml(articulo)).toMatch(/<time datetime="\d{4}-\d{2}-\d{2}">\d{1,2} de [a-z]+ de \d{4}<\/time>/);
    }
    const marco = marcoHtml('');
    expect(marco).toContain('href="/registro"');
    for (const ruta of [...RUTAS_PRODUCTO, '/blog', '/legal']) expect(marco).toContain(`href="${ruta}"`);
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
    expect(desdeWww.map((r) => r.source).sort()).toEqual(['/blog', '/blog/:path*', '/llms.txt', '/sitemap.xml', ...RUTAS_PRODUCTO].sort());
    for (const r of desdeWww) expect(r.destination.startsWith(`${URL_BASE}/`)).toBe(true);
  });
});

const desescapar = (texto: string) => texto.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

describe('preguntas frecuentes y planes de la portada', () => {
  it('el HTML estático de index.html trae exactamente las mismas preguntas', () => {
    const bloque = plantilla.slice(plantilla.indexOf('<h2>Preguntas frecuentes sobre LukApp</h2>'), plantilla.indexOf('<h2 id="finanzas-personales">'));
    const pares = [...bloque.matchAll(/<h3>([^<]*)<\/h3>\s*<p>([^<]*)<\/p>/g)].map(([, pregunta, respuesta]) => ({ pregunta: desescapar(pregunta!), respuesta: desescapar(respuesta!) }));
    expect(pares).toEqual(PREGUNTAS_PORTADA);
  });

  it('el FAQPage de index.html dice lo mismo que la portada', () => {
    const datos = JSON.parse(plantilla.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as { '@graph': { '@type': string; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] }[] };
    const faq = datos['@graph'].find((nodo) => nodo['@type'] === 'FAQPage')!;
    expect(faq.mainEntity!.map((q) => ({ pregunta: q.name, respuesta: q.acceptedAnswer.text }))).toEqual(PREGUNTAS_PORTADA);
  });

  it('la portada de React muestra cada pregunta, los planes y sus precios', () => {
    const html = desescapar(renderToStaticMarkup(createElement(PlanesYPreguntas)));
    for (const { pregunta, respuesta } of PREGUNTAS_PORTADA) {
      expect(html).toContain(pregunta);
      expect(html).toContain(respuesta);
    }
    for (const plan of [PLANES_PUBLICOS.gratis, PLANES_PUBLICOS.premium]) {
      expect(html).toContain(plan.precio);
      for (const linea of plan.incluye) expect(html).toContain(linea);
    }
    expect(html).toContain('Finanzas compartidas');
    expect(html).toContain('asesor con IA');
  });

  it('los precios del FAQ, llms.txt y los datos estructurados coinciden', () => {
    expect(PLANES_PUBLICOS.premium.precio).toBe('$9.900 COP al mes o $79.900 COP al año');
    expect(llmsTxt()).toContain('$9.900 COP al mes o $79.900 COP al año');
    expect(plantilla).toContain('"price": "9900"');
    expect(plantilla).toContain('"price": "79900"');
  });
});

describe('páginas legales con HTML propio', () => {
  for (const pagina of paginasLegales()) {
    it(`${pagina.ruta} trae su título, canonical y encabezado`, () => {
      const html = htmlDePagina(plantilla, pagina);
      expect(html).toContain(`<title>${pagina.titulo}</title>`);
      expect(html).toContain(`<link rel="canonical" href="${URL_BASE}${pagina.ruta}" />`);
      expect(html).toContain('<meta property="og:type" content="website" />');
      expect(html).toContain(`<div id="root"><main class="seo-pagina">${pagina.interiorHtml}</main></div>`);
      // No hereda el fondo del blog: la página de React tiene su propio diseño.
      expect(html).toContain('<body class="fin-page">');
    });
  }

  it('vercel.json entrega /legal, /terminos y /eliminar-datos desde su archivo', () => {
    const vercel = JSON.parse(leer('vercel.json')) as { rewrites: { source: string; destination: string }[] };
    const destino = (source: string) => vercel.rewrites.find((r) => r.source === source)?.destination;
    expect(destino('/legal')).toBe('/legal.html');
    expect(destino('/terminos')).toBe('/legal.html');
    expect(destino('/eliminar-datos')).toBe('/eliminar-datos.html');
    const indiceGeneral = vercel.rewrites.findIndex((r) => r.source.startsWith('/(app|'));
    expect(vercel.rewrites.findIndex((r) => r.source === '/legal')).toBeLessThan(indiceGeneral);
  });

  it('la página legal de React pone el mismo título que su HTML generado', () => {
    const [legal] = paginasLegales();
    expect(leer('src/features/lukapp/components/LegalLukApp.tsx')).toContain(`document.title = '${legal!.titulo}'`);
    expect(leer('src/apps-dashboard/AppsRoot.tsx')).toContain("RUTAS_CON_TITULO_PROPIO = new Set(['/legal', '/terminos'])");
  });

  it('el sitemap incluye /legal', () => {
    expect(sitemapXml('2026-12-15')).toContain(`<loc>${URL_BASE}/legal</loc>`);
  });
});

const textoPlano = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('guías largas y páginas de producto', () => {
  it('las rutas de producto de la app coinciden con las páginas', () => {
    expect(PAGINAS_PRODUCTO.map((p) => p.ruta)).toEqual([...RUTAS_PRODUCTO]);
  });

  it('cada página de producto se sirve desde su archivo en Vercel y en Express', () => {
    const vercel = JSON.parse(leer('vercel.json')) as { rewrites: { source: string; destination: string }[] };
    const servidor = leer('server.ts');
    for (const ruta of RUTAS_PRODUCTO) {
      expect(vercel.rewrites.find((r) => r.source === ruta)?.destination).toBe(`${ruta}.html`);
      expect(archivoDeRuta(ruta)).toBe(`${ruta.slice(1)}.html`);
      expect(servidor).toContain(`'${ruta}'`);
    }
  });

  it('ningún título ni descripción se corta en Google', () => {
    for (const pagina of paginasBlog()) {
      expect(pagina.titulo.length, pagina.ruta).toBeLessThanOrEqual(60);
      expect(pagina.descripcion.length, pagina.ruta).toBeLessThanOrEqual(155);
    }
  });

  it('los slugs y las rutas no se repiten', () => {
    const rutas = [...ARTICULOS_SEO, ...PAGINAS_PRODUCTO].map(rutaArticulo);
    expect(new Set(rutas).size).toBe(rutas.length);
  });

  it('las guías largas tienen al menos 700 palabras', () => {
    const largas = ARTICULOS_SEO.filter((a) => a.fecha === '2026-12-15');
    expect(largas.length).toBeGreaterThanOrEqual(5);
    for (const articulo of largas) {
      const palabras = textoPlano(interiorBlogHtml(articulo)).split(' ').length;
      expect(palabras, articulo.slug).toBeGreaterThanOrEqual(700);
    }
  });

  it('cada artículo relacionado existe', () => {
    const claves = new Set([...ARTICULOS_SEO.map((a) => a.slug), ...PAGINAS_PRODUCTO.map(rutaArticulo)]);
    for (const a of [...ARTICULOS_SEO, ...PAGINAS_PRODUCTO]) {
      for (const r of a.relacionados ?? []) expect(claves.has(r), `${a.slug} → ${r}`).toBe(true);
    }
  });

  it('las páginas de producto usan migas a la portada y WebPage, no Article', () => {
    for (const pagina of PAGINAS_PRODUCTO) {
      const html = interiorBlogHtml(pagina);
      expect(html).toContain(`<nav aria-label="Migas de pan"><a href="/">LukApp</a> / `);
      expect(html).not.toContain(`href="/blog">Blog</a> /`);
      const generada = paginasBlog().find((p) => p.ruta === pagina.ruta)!;
      expect(JSON.stringify(generada.datos)).toContain('"@type":"WebPage"');
      expect(generada.tipoOg).toBe('website');
    }
  });

  it('los precios publicados salen de los planes', () => {
    const precios = textoPlano(interiorBlogHtml(PAGINAS_PRODUCTO.find((p) => p.ruta === '/precios')));
    expect(precios).toContain(PLANES_PUBLICOS.premium.precio);
    for (const linea of PLANES_PUBLICOS.gratis.incluye) expect(precios).toContain(linea);
  });

  it('ninguna página afirma lo que la app no hace', () => {
    for (const a of [...ARTICULOS_SEO, ...PAGINAS_PRODUCTO]) {
      const texto = textoPlano(interiorBlogHtml(a)).toLowerCase();
      expect(texto, a.slug).not.toMatch(/disponible en (el )?app store|descárgala en (el )?app store|lee (tus )?notificaciones|se conecta (automáticamente )?a tu banco y/);
    }
  });

  it('el sitemap, el blog y llms.txt enlazan las páginas de producto', () => {
    const xml = sitemapXml('2026-12-15');
    for (const ruta of RUTAS_PRODUCTO) {
      expect(xml).toContain(`<loc>${URL_BASE}${ruta}</loc>`);
      expect(interiorBlogHtml()).toContain(`href="${ruta}"`);
      expect(llmsTxt()).toContain(`${URL_BASE}${ruta}`);
    }
    expect(xml).toContain(`<loc>${URL_BASE}/blog</loc><lastmod>2026-12-15</lastmod>`);
  });

  it('la portada enlaza las páginas de producto en React y en el HTML estático', () => {
    const landing = leer('src/features/lukapp/components/LandingLukApp.tsx');
    for (const ruta of RUTAS_PRODUCTO) {
      expect(landing).toContain(`href="${ruta}"`);
      expect(plantilla).toContain(`href="${ruta}"`);
    }
  });

  it('React pinta cada página de producto igual que el HTML estático', () => {
    for (const pagina of PAGINAS_PRODUCTO) {
      const html = renderToStaticMarkup(createElement(SeoContenido, { articulo: pagina }));
      expect(html).toContain(interiorBlogHtml(pagina));
    }
  });
});
