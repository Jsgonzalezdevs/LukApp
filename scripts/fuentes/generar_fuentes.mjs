#!/usr/bin/env node
/**
 * Genera public/fuentes/poppins-*.woff2: la tipografía de LukApp servida desde
 * el propio dominio.
 *
 *   npm install --no-save subset-font
 *   node scripts/fuentes/generar_fuentes.mjs
 *
 * Antes venía de Google Fonts, y su hoja de estilos frenaba el primer pintado:
 * el navegador tenía que conectarse a otro dominio antes de mostrar una letra,
 * y con mala señal la pantalla se quedaba en blanco esperándola.
 *
 * El origen son las mismas TTF que trae la app de Android, así que las dos apps
 * comparten la letra (licencia OFL en apps/android/licencias). Cada TTF pesa
 * unos 155 KB porque incluye el devanagari; aquí queda solo el alfabeto latino,
 * con el mismo rango que servía Google, y baja a unos 8 KB.
 *
 * `subset-font` no es dependencia del proyecto a propósito: solo hace falta el
 * día que se cambie la tipografía. Si eso pasa, cambia también el nombre de los
 * archivos: se sirven con caché de un año.
 */
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ORIGEN = resolve(RAIZ, 'apps/android/app/src/main/res/font');
const DESTINO = resolve(RAIZ, 'public/fuentes');

let subsetFont;
try {
  // SUBSET_FONT permite usar una copia instalada en otra carpeta.
  subsetFont = createRequire(process.env.SUBSET_FONT ?? import.meta.url)('subset-font');
} catch {
  console.error('Falta la herramienta. Corre antes: npm install --no-save subset-font');
  process.exit(1);
}

/** El rango «latin» de Google Fonts. Debe coincidir con `unicode-range` en src/fuentes.css. */
const RANGOS = [
  [0x0000, 0x00ff], [0x0131], [0x0152, 0x0153], [0x02bb, 0x02bc], [0x02c6], [0x02da], [0x02dc],
  [0x0304], [0x0308], [0x0329], [0x2000, 0x206f], [0x20ac], [0x2122], [0x2191], [0x2193],
  [0x2212], [0x2215], [0xfeff], [0xfffd],
];
const LETRAS = RANGOS.flatMap(([desde, hasta = desde]) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => String.fromCodePoint(desde + i))).join('');

const PESOS = {
  regular: 'poppins-400',
  medium: 'poppins-500',
  semibold: 'poppins-600',
  bold: 'poppins-700',
  extrabold: 'poppins-800',
  italic: 'poppins-400-italica',
};

await mkdir(DESTINO, { recursive: true });
for (const [origen, destino] of Object.entries(PESOS)) {
  const ttf = await readFile(resolve(ORIGEN, `poppins_${origen}.ttf`));
  const woff2 = await subsetFont(ttf, LETRAS, { targetFormat: 'woff2' });
  await writeFile(resolve(DESTINO, `${destino}.woff2`), woff2);
  console.log(`${destino}.woff2  ${(ttf.length / 1024).toFixed(0)} KB → ${(woff2.length / 1024).toFixed(1)} KB`);
}
