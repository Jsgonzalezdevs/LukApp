/**
 * Prepara el arranque de cada pantalla al terminar el build:
 *
 *  1. Escribe en index.html la lista #precargas: qué archivos necesita la
 *     portada, el acceso, el panel y las páginas legales. Sin ella el navegador
 *     los descubre en escalera —baja uno, lo lee, se entera del siguiente— y
 *     cada escalón es una ida y vuelta a la red del celular.
 *  2. Genera dist/app.html, la página que reciben las rutas de la app
 *     (vercel.json): la plantilla sin la portada adentro. Pesa una cuarta parte
 *     y no enseña la página de venta a quien ya es usuario.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { archivoDeModulo, archivosPara, entradasDe, type Bundle } from './grafo.ts';

const MONTAR = 'src/arranque/montar.tsx';
const APP = 'src/apps-dashboard/AppsRoot.tsx';

/** Los módulos con que abre cada pantalla. Los elige src/arranque/montar.tsx. */
export const MODULOS_DE_ARRANQUE = {
  portada: [MONTAR, 'src/arranque/PaginaPortada.tsx'],
  acceso: [MONTAR, APP, 'src/features/lukapp/components/LoginPanel.tsx'],
  panel: [MONTAR, APP, 'src/features/lukapp/LukAppApp.tsx'],
  legal: [MONTAR, 'src/arranque/PaginaLegal.tsx'],
  'eliminar-datos': [MONTAR, 'src/features/lukapp/components/SolicitudEliminacionDatos.tsx'],
} as const;

export type GrupoDePrecarga = keyof typeof MODULOS_DE_ARRANQUE;
export type Precargas = Record<GrupoDePrecarga, string[]>;

/** Las hojas van primero: sin ellas nada se puede dibujar. */
export const calcularPrecargas = (bundle: Bundle): Precargas => {
  // La entrada y lo que ella importa ya vienen enlazados en el HTML.
  const yaEnlazados = new Set(archivosPara(bundle, entradasDe(bundle)).js);
  const grupo = (modulos: readonly string[]) => {
    const { js, css } = archivosPara(bundle, modulos.map((m) => archivoDeModulo(bundle, m)));
    return [...css, ...js.filter((archivo) => !yaEnlazados.has(archivo))].map((archivo) => `/${archivo}`);
  };
  return Object.fromEntries(
    Object.entries(MODULOS_DE_ARRANQUE).map(([nombre, modulos]) => [nombre, grupo(modulos)]),
  ) as Precargas;
};

const MARCA = '<!--precargas-->';
const PRECARGAS = /\s*<script type="application\/json" id="precargas">([\s\S]*?)<\/script>/;

const bloquePrecargas = (precargas: Partial<Precargas>): string =>
  `<script type="application/json" id="precargas">${JSON.stringify(precargas)}</script>`;

export const escribirPrecargas = (html: string, precargas: Precargas): string => {
  if (!html.includes(MARCA)) throw new Error(`arranque: falta ${MARCA} en index.html.`);
  return html.replace(MARCA, bloquePrecargas(precargas));
};

export const leerPrecargas = (html: string): Precargas => {
  const json = PRECARGAS.exec(html)?.[1];
  if (!json) throw new Error('arranque: la plantilla compilada no trae la lista de precargas.');
  return JSON.parse(json) as Precargas;
};

/** Reemplaza una sola aparición; si la plantilla cambió, el build falla en vez de publicar una página a medias. */
const cambiarUna = (html: string, patron: RegExp, nuevo: string, que: string): string => {
  const veces = html.match(new RegExp(patron.source, `${patron.flags.replace('g', '')}g`))?.length ?? 0;
  if (veces !== 1) throw new Error(`arranque: se esperaba una sola aparición de ${que} en index.html y hay ${veces}.`);
  return html.replace(patron, () => nuevo);
};

/** La página de la app a partir de la plantilla compilada. */
export const htmlDeLaApp = (plantilla: string): string => {
  const espera = plantilla.match(/<!--espera-inicio-->([\s\S]*?)<!--espera-fin-->/)?.[1];
  if (!espera) throw new Error('arranque: index.html perdió la pantalla de espera (espera-inicio / espera-fin).');
  const precargas = leerPrecargas(plantilla);
  let html = plantilla;
  html = cambiarUna(html, /<html lang="es" class="fin-html">/, '<html lang="es" class="fin-html es-app">', '<html>');
  html = cambiarUna(html, /<meta name="robots" content="[^"]*" \/>/, '<meta name="robots" content="noindex, nofollow, noarchive" />', 'la meta robots');
  html = cambiarUna(html, /\s*<meta name="googlebot" content="[^"]*" \/>/, '', 'la meta googlebot');
  html = cambiarUna(html, /\s*<link rel="canonical" href="[^"]*" \/>/, '', 'el canonical');
  html = cambiarUna(html, /\s*<style data-bloque="portada">[\s\S]*?<\/style>/, '', 'los estilos de la portada');
  html = cambiarUna(html, /\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '', 'los datos estructurados');
  html = cambiarUna(html, /<!--raiz-inicio-->[\s\S]*<!--raiz-fin-->/, espera, 'el contenido de #root');
  // Solo lo de la app: el service worker guarda todo lo que esta página nombra
  // (public/sw.js), y así no baja la portada para tenerla sin conexión.
  html = cambiarUna(html, PRECARGAS, '', 'la lista de precargas').replace(
    /(\s*)<script data-bloque="arranque">/,
    (inicio, espacio: string) => `${espacio}${bloquePrecargas({ acceso: precargas.acceso, panel: precargas.panel })}${inicio}`,
  );
  return html;
};

export const ARCHIVO_APP = 'app.html';

export const pluginArranque = (): Plugin => {
  let dirSalida = 'dist';
  return {
    name: 'lukapp:arranque',
    apply: 'build',
    configResolved(config) {
      dirSalida = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html, contexto) => escribirPrecargas(html, calcularPrecargas(contexto.bundle as unknown as Bundle)),
    },
    closeBundle() {
      const plantilla = readFileSync(path.join(dirSalida, 'index.html'), 'utf8');
      writeFileSync(path.join(dirSalida, ARCHIVO_APP), htmlDeLaApp(plantilla));
    },
  };
};
