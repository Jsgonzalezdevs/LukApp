import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// supabase/comprobar_migraciones.sql es la única forma de saber qué falta en
// producción, porque las migraciones se aplican a mano. Si alguien añade una
// migración y no su comprobación, la consulta diría «están todas» sin mirarla.
const raiz = join(__dirname, '..', '..', '..');
const consulta = readFileSync(join(raiz, 'supabase', 'comprobar_migraciones.sql'), 'utf8');
const migraciones = readdirSync(join(raiz, 'supabase', 'migrations'))
  // iCloud deja copias «… 2.sql»; no son migraciones.
  .filter((nombre) => nombre.endsWith('.sql') && !/ \d+\.sql$/.test(nombre))
  .map((nombre) => nombre.replace(/\.sql$/, ''));

const sinComentarios = consulta.replace(/--[^\n]*/g, '');
const filas = [...sinComentarios.matchAll(/\('(\d[\w]*)',/g)].map((m) => m[1]);

describe('comprobar_migraciones.sql', () => {
  it('nombra cada migración, con fila propia o explicando qué otra la cubre', () => {
    const olvidadas = migraciones.filter((m) => !consulta.includes(m));
    expect(olvidadas).toEqual([]);
  });

  it('solo comprueba migraciones que existen', () => {
    expect(filas.filter((f) => !migraciones.includes(f))).toEqual([]);
    expect(new Set(filas).size).toBe(filas.length);
  });

  it('tiene los paréntesis y las comillas cerrados', () => {
    // No hay Postgres en las pruebas; esto atrapa lo que rompería el Run.
    const sinTextos = sinComentarios.replace(/'(?:[^']|'')*'/g, "''");
    expect((sinTextos.match(/'/g) ?? []).length % 2).toBe(0);
    let abiertos = 0;
    for (const caracter of sinTextos) {
      if (caracter === '(') abiertos += 1;
      if (caracter === ')') abiertos -= 1;
      expect(abiertos).toBeGreaterThanOrEqual(0);
    }
    expect(abiertos).toBe(0);
  });
});
