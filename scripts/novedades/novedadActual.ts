/**
 * La app solo enseña la novedad de arriba, pero para leerla importaba el
 * historial completo: cientos de versiones, unos 40 KB comprimidos. Ese
 * archivo cambia en cada lanzamiento, así que nunca quedaba en caché y cada
 * persona lo volvía a bajar con cada versión nueva.
 *
 * Este plugin lee src/features/lukapp/novedades.ts al compilar y le entrega a
 * la app un módulo con esa sola entrada: `virtual:novedad-actual`. El archivo
 * se sigue editando igual que siempre: una entrada nueva arriba de NOVEDADES.
 */
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

export interface NovedadLeida {
  version: string;
  fecha: string;
  texto: string;
}

export const ID_NOVEDAD_ACTUAL = 'virtual:novedad-actual';
const ID_RESUELTO = `\0${ID_NOVEDAD_ACTUAL}`;

/** Un texto entre comillas simples de TypeScript, ya sin sus escapes. */
const CADENA = String.raw`'((?:[^'\\]|\\.)*)'`;
const ENTRADA = new RegExp(
  String.raw`\{\s*version:\s*${CADENA},\s*fecha:\s*${CADENA},\s*texto:\s*${CADENA},?\s*\}`,
  'g',
);

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', b: '\b', f: '\f', v: '\v' };

const desescapar = (texto: string): string =>
  texto.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, escape: string) => {
    if (escape.length > 1 && escape[0] === 'u') return String.fromCodePoint(parseInt(escape.replace(/[u{}]/g, ''), 16));
    if (escape.length === 3 && escape[0] === 'x') return String.fromCharCode(parseInt(escape.slice(1), 16));
    return ESCAPES[escape] ?? escape;
  });

/**
 * Las entradas de NOVEDADES en el orden del archivo. Una prueba compara el
 * resultado con el arreglo real: si alguien escribe una entrada en otra forma
 * (comillas dobles, varias líneas raras), falla ahí y no en producción.
 */
export const leerNovedades = (fuente: string): NovedadLeida[] => {
  const inicio = fuente.indexOf('export const NOVEDADES');
  if (inicio === -1) return [];
  const apertura = fuente.indexOf('[', inicio);
  const cierre = fuente.indexOf('\n];', apertura);
  if (apertura === -1 || cierre === -1) return [];
  const cuerpo = fuente.slice(apertura + 1, cierre);
  return [...cuerpo.matchAll(ENTRADA)].map(([, version, fecha, texto]) => ({
    version: desescapar(version!),
    fecha: desescapar(fecha!),
    texto: desescapar(texto!),
  }));
};

export const pluginNovedadActual = (archivoNovedades: string): Plugin => ({
  name: 'lukapp-novedad-actual',
  resolveId: (id) => (id === ID_NOVEDAD_ACTUAL ? ID_RESUELTO : null),
  load(id) {
    if (id !== ID_RESUELTO) return null;
    this.addWatchFile(archivoNovedades);
    const actual = leerNovedades(readFileSync(archivoNovedades, 'utf8'))[0] ?? null;
    return `export const NOVEDAD_ACTUAL = ${JSON.stringify(actual)};\n`;
  },
});
