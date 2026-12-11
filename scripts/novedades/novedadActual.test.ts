import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NOVEDADES } from '../../src/features/lukapp/novedades';
import { leerNovedades } from './novedadActual';
import { NOVEDAD_ACTUAL } from 'virtual:novedad-actual';

const fuente = readFileSync(resolve(process.cwd(), 'src/features/lukapp/novedades.ts'), 'utf8');

describe('la novedad que ve la app', () => {
  it('lee todas las entradas del archivo igual que TypeScript', () => {
    // Si falla, alguien escribió una entrada en otra forma: déjala como las
    // demás ({ version: '…', fecha: '…', texto: '…' }) para que el plugin la lea.
    expect(leerNovedades(fuente)).toEqual(NOVEDADES.map(({ version, fecha, texto }) => ({ version, fecha, texto })));
  });

  it('entrega solo la de arriba, que es la versión actual', () => {
    expect(NOVEDAD_ACTUAL).toEqual(NOVEDADES[0]);
  });

  it('entiende los escapes de una cadena con comillas simples', () => {
    const ejemplo = "export const NOVEDADES = [\n  { version: '1.0.0', fecha: '2026-01-01', texto: 'Ya no dice \\'error\\' y usa \\u00e9 y \\\\ barra' },\n];";
    expect(leerNovedades(ejemplo)).toEqual([{ version: '1.0.0', fecha: '2026-01-01', texto: "Ya no dice 'error' y usa é y \\ barra" }]);
  });

  it('no inventa nada si el archivo no tiene el arreglo', () => {
    expect(leerNovedades('export const OTRA = [];')).toEqual([]);
  });
});
