import { describe, expect, it } from 'vitest';
import { contextoConsultaIA, libroDeDatos } from './consultaAsesor';

const fila = (occurred_on: string, amount_cop: number, description: string, extra: Record<string, unknown> = {}) =>
  ({ id: `${occurred_on}${amount_cop}`, kind: 'gasto', category: 'comida', cuenta_id: 'c1', occurred_on, amount_cop, description, ...extra });

const libro = libroDeDatos({
  transacciones: [
    fila('2026-12-20', 41_000, 'Rappi'), fila('2026-11-02', 70_000, 'Rappi'),
    // Más viejo que lo que cabe en el expediente: igual tiene que contar.
    ...Array.from({ length: 600 }, (_, i) => fila('2024-01-10', 1_000 + i, 'Tienda')),
    fila('2024-02-10', 5_000, 'Rappi'),
  ],
  categorias: [{ id: 'p1', nombre: 'Mascotas' }],
  cajitas: [{ id: 'c1', nombre: 'Nequi' }],
});
const pedir = (pregunta: string, previas: string[] = []) => contextoConsultaIA(pregunta, previas, libro, '2026-12-29');
const datos = (texto: string) => JSON.parse(texto.slice(texto.indexOf('['), texto.indexOf('\n')));

describe('contextoConsultaIA', () => {
  it('suma todo el historial, no la muestra del expediente', () => {
    const [r] = datos(pedir('¿Por qué gasté tanto en Rappi este mes?'));
    expect(r).toMatchObject({ que: 'gastos en Rappi', totalCop: 41_000, movimientos: 1, desde: '2026-12-01', hasta: '2026-12-31', todoSuHistorial: { totalCop: 116_000, cantidad: 3 } });
  });
  it('sigue el tema de la pregunta anterior', () => {
    expect(datos(pedir('¿y el mes pasado?', ['¿Cuánto llevo en Rappi?']))[0]).toMatchObject({ que: 'gastos en Rappi', totalCop: 70_000 });
  });
  it('avisa si no hubo coincidencias', () => {
    expect(pedir('¿Cuánto gasté en Netflix?')).toContain('No hubo movimientos que coincidan');
  });
  it('no aporta nada en una pregunta que no es de sumas', () => {
    expect(pedir('hola')).toBe('');
    // No sabe descontar: mejor sin cifra «exacta» que con una que no era.
    expect(pedir('¿Cuánto gasté sin contar Rappi?')).toBe('');
    expect(pedir('¿Cuánto tengo en Nequi?')).toBe('');
  });
  it('no crece sin control ni manda ids internos', () => {
    const texto = pedir('¿Cuánto gasté en Rappi, tienda y Nequi entre enero de 2024 y diciembre de 2026?');
    expect(texto.length).toBeLessThan(2_300);
    expect(texto).not.toContain('"c1"');
  });
});
