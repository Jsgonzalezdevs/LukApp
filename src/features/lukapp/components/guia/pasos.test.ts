import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../../sections';
import { PASOS_BASICOS, PASOS_POR_SECCION, type PasoGuia } from './pasos';

const COMPONENTES = path.resolve(__dirname, '..');
const codigo = readdirSync(COMPONENTES)
  .filter((archivo) => archivo.endsWith('.tsx') && !archivo.endsWith('.test.tsx'))
  .map((archivo) => readFileSync(path.join(COMPONENTES, archivo), 'utf8'))
  .join('\n');

/** Las de la barra se arman con el id de la sección, así que no salen literales. */
const DE_LA_BARRA = SECTIONS.map(({ id }) => `nav-${id}`);
const existe = (ancla: string) =>
  DE_LA_BARRA.includes(ancla) ||
  new RegExp(`data-guia=(?:"${ancla}"|\\{[^}]*'${ancla}')`).test(codigo);

const todos: PasoGuia[] = [...PASOS_BASICOS, ...Object.values(PASOS_POR_SECCION).flat()];

describe('los pasos de la guía', () => {
  // El saldo perdió su ancla en un rediseño y la guía siguió meses hablando de
  // él sin señalarlo. Quitar una marca ahora rompe esta prueba.
  it.each(todos.map((p) => [p.titulo, p] as const))('«%s» señala algo que existe en la app', (_, paso) => {
    expect(existe(paso.ancla)).toBe(true);
    if (paso.respaldo) expect(existe(paso.respaldo)).toBe(true);
  });

  it.each(todos.map((p) => [p.titulo, p] as const))('«%s» se entiende de un vistazo', (_, paso) => {
    expect(paso.emoji).not.toBe('');
    expect(paso.titulo.length).toBeLessThanOrEqual(20);
    expect(paso.texto.length).toBeLessThanOrEqual(60);
  });
});
