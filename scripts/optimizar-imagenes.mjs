#!/usr/bin/env node
/**
 * Saca las versiones livianas de las imágenes que se ven al abrir LukApp.
 *
 *   node scripts/optimizar-imagenes.mjs      # necesita cwebp (brew install webp)
 *
 * El arte original no se toca: cada fila toma el PNG tal como lo entregó diseño
 * y escribe al lado un WebP del mismo dibujo. Las que se ven chicas salen al
 * doble o triple del tamaño en que se pintan, que es lo que un celular alcanza
 * a mostrar; el isotipo original mide 2040 px y pesaba 118 KB para dibujarse a
 * 32 px en la pantalla de acceso.
 */
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLICO = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
const SIN_PERDIDA = ['-lossless', '-z', '9'];

const IMAGENES = [
  // La marca y el distintivo de Google van sin pérdida: tienen bordes limpios y
  // colores planos, y así además pesan menos.
  ['brand/lukapp-isotipo.png', 'brand/lukapp-isotipo-128.webp', ['-resize', '128', '128', ...SIN_PERDIDA]],
  ['tiendas/google-play.png', 'tiendas/google-play.webp', SIN_PERDIDA],
  ['brand/luki-nutria-saludo-transparente.png', 'brand/luki-nutria-saludo-transparente.webp', ['-q', '80', '-alpha_q', '90', '-m', '6']],
];

const kb = (ruta) => `${(statSync(ruta).size / 1024).toFixed(1)} KB`;

for (const [origen, destino, opciones] of IMAGENES) {
  const de = resolve(PUBLICO, origen);
  const a = resolve(PUBLICO, destino);
  execFileSync('cwebp', ['-quiet', ...opciones, de, '-o', a]);
  console.log(`${destino}  ${kb(de)} → ${kb(a)}`);
}
