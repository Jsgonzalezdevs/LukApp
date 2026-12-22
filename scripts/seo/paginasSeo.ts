/**
 * Google, y sobre todo los rastreadores de IA que arman resúmenes, leen el HTML
 * que devuelve el servidor. Antes cada ruta del blog devolvía la misma portada
 * y el artículo solo aparecía al ejecutar JavaScript: para muchos de ellos el
 * blog no existía.
 *
 * Este plugin, al terminar el build, toma dist/index.html y escribe un HTML
 * propio por cada ruta del blog (dist/blog.html y dist/blog/<slug>.html) y las
 * páginas legales (dist/legal.html, dist/eliminar-datos.html) con su
 * título, descripción, canonical, Open Graph, datos estructurados y el texto
 * completo dentro de #root. También genera dist/sitemap.xml y dist/llms.txt
 * desde el mismo contenido.
 *
 * El blog y las páginas de producto quedan terminadas: llevan su hoja de
 * estilos adentro y main.tsx no monta React sobre ellas. Las legales sí lo
 * montan, porque tienen un formulario y términos que llegan de la API.
 *
 * El contenido vive en src/features/lukapp/seo/contenidoSeo.ts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { URL_BASE, llmsTxt, marcoHtml, paginasBlog, paginasLegales, sitemapXml, type PaginaSeo } from '../../src/features/lukapp/seo/contenidoSeo.ts';
import type { Precargas } from '../rendimiento/arranque.ts';

const escaparAtributo = (texto: string): string =>
  texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Reemplaza una sola aparición; si la plantilla cambió y no está, el build falla en vez de publicar una página a medias. */
const reemplazarUna = (html: string, patron: RegExp, nuevo: string, que: string): string => {
  const coincidencias = html.match(new RegExp(patron.source, patron.flags.includes('g') ? patron.flags : `${patron.flags}g`));
  if (coincidencias?.length !== 1) throw new Error(`paginasSeo: se esperaba una sola aparición de ${que} en dist/index.html y hay ${coincidencias?.length ?? 0}.`);
  return html.replace(patron, () => nuevo);
};

const metaContenido = (atributo: 'name' | 'property', clave: string) =>
  new RegExp(`<meta ${atributo}="${clave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" content="[^"]*" ?/?>`);

const ESTILOS = 'src/features/lukapp/styles/paginasSeo.css';

/** La hoja de estas páginas, sin comentarios ni sangrías: viaja dentro de cada una. */
export const estilosDeContenido = (): string =>
  readFileSync(path.resolve(process.cwd(), ESTILOS), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '');

const leerPrecargas = (plantilla: string): Partial<Precargas> => {
  const json = plantilla.match(/<script type="application\/json" id="precargas">([\s\S]*?)<\/script>/)?.[1];
  return json ? JSON.parse(json) as Precargas : {};
};

/** Los archivos que React va a necesitar en las páginas que sí lo montan. */
const enlacesDePrecarga = (archivos: readonly string[] = []): string =>
  archivos.map((ruta) => (ruta.endsWith('.css')
    ? `<link rel="preload" as="style" crossorigin href="${ruta}">`
    : `<link rel="modulepreload" crossorigin href="${ruta}">`)).join('\n    ');

/** El HTML completo de una página del blog a partir de la plantilla compilada. */
export const htmlDePagina = (plantilla: string, pagina: PaginaSeo): string => {
  const url = `${URL_BASE}${pagina.ruta}`;
  const titulo = escaparAtributo(pagina.titulo);
  const descripcion = escaparAtributo(pagina.descripcion);
  let html = plantilla;
  html = reemplazarUna(html, /<title>[^<]*<\/title>/, `<title>${titulo}</title>`, '<title>');
  html = reemplazarUna(html, metaContenido('name', 'description'), `<meta name="description" content="${descripcion}" />`, 'la meta description');
  html = reemplazarUna(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`, 'el canonical');
  html = reemplazarUna(html, metaContenido('property', 'og:type'), `<meta property="og:type" content="${pagina.tipoOg ?? 'article'}" />`, 'og:type');
  html = reemplazarUna(html, metaContenido('property', 'og:url'), `<meta property="og:url" content="${url}" />`, 'og:url');
  html = reemplazarUna(html, metaContenido('property', 'og:title'), `<meta property="og:title" content="${titulo}" />`, 'og:title');
  html = reemplazarUna(html, metaContenido('property', 'og:description'), `<meta property="og:description" content="${descripcion}" />`, 'og:description');
  html = reemplazarUna(html, metaContenido('name', 'twitter:title'), `<meta name="twitter:title" content="${titulo}" />`, 'twitter:title');
  html = reemplazarUna(html, metaContenido('name', 'twitter:description'), `<meta name="twitter:description" content="${descripcion}" />`, 'twitter:description');
  // Los datos de la portada (aplicación, preguntas de la portada) no describen
  // un artículo: se cambian por los de la página. `<` escapado para que ningún
  // texto pueda cerrar el <script>.
  const datos = JSON.stringify(pagina.datos).replace(/</g, '\\u003c');
  html = reemplazarUna(
    html,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json" data-seo-pagina="${pagina.ruta}">${datos}</script>`,
    'los datos estructurados',
  );
  // Nada del arranque de la app ni de la portada: ni su decisión, ni su lista
  // de archivos, ni los estilos del hero.
  const completa = pagina.cuerpoSeo !== false;
  const precargas = leerPrecargas(plantilla)[pagina.ruta.slice(1) as keyof Precargas];
  html = html.replace(/\s*<script type="application\/json" id="precargas">[\s\S]*?<\/script>|\s*<!--precargas-->/, '');
  html = reemplazarUna(html, /\s*<script data-bloque="arranque">[\s\S]*?<\/script>/, '', 'la decisión de arranque');
  html = reemplazarUna(html, /\s*<style data-bloque="arranque">[\s\S]*?<\/style>/, '', 'los estilos de la espera');
  html = reemplazarUna(
    html,
    /<style data-bloque="portada">[\s\S]*?<\/style>/,
    [`<style data-bloque="contenido">${estilosDeContenido()}</style>`, completa ? '' : enlacesDePrecarga(precargas)].filter(Boolean).join('\n    '),
    'los estilos de la portada',
  );
  html = reemplazarUna(
    html,
    /<!--raiz-inicio-->[\s\S]*<!--raiz-fin-->/,
    completa ? marcoHtml(pagina.interiorHtml) : `<main class="seo-pagina">${pagina.interiorHtml}</main>`,
    'el contenido de #root',
  );
  if (completa) html = reemplazarUna(html, /<body class="fin-page">/, '<body class="fin-page pagina-seo">', '<body>');
  return html;
};

/** La ruta del archivo en dist: /blog → blog.html, /blog/x → blog/x.html. */
export const archivoDeRuta = (ruta: string): string => `${ruta.replace(/^\//, '')}.html`;

export function pluginPaginasSeo(): Plugin {
  let dirSalida = 'dist';
  return {
    name: 'lukapp-paginas-seo',
    apply: 'build',
    configResolved(config) {
      dirSalida = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const plantilla = readFileSync(path.join(dirSalida, 'index.html'), 'utf8');
      for (const pagina of [...paginasBlog(), ...paginasLegales()]) {
        const destino = path.join(dirSalida, archivoDeRuta(pagina.ruta));
        mkdirSync(path.dirname(destino), { recursive: true });
        writeFileSync(destino, htmlDePagina(plantilla, pagina));
      }
      const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      writeFileSync(path.join(dirSalida, 'sitemap.xml'), sitemapXml(hoy));
      writeFileSync(path.join(dirSalida, 'llms.txt'), llmsTxt());
    },
  };
}
