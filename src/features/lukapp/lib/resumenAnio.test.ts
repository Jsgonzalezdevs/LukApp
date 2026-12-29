import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { anioDelResumen, personalidadDelAnio, resumenDelAnio, textoAnualParaCompartir } from './resumenAnio';

let n = 0;
const tx = (occurredOn: string, kind: 'gasto' | 'ingreso', amountCop: number, category = 'comida', description = ''): Transaction =>
  ({ id: String(n++), kind, amountCop, category, description, occurredOn }) as Transaction;

const DATOS: Transaction[] = [
  tx('2026-01-15', 'ingreso', 3_000_000, 'salario'),
  tx('2026-01-16', 'gasto', 200_000, 'comida'),
  tx('2026-03-06', 'gasto', 900_000, 'viajes', 'Tiquetes'),
  tx('2026-03-13', 'gasto', 100_000, 'comida'),
  tx('2026-07-01', 'ingreso', 3_000_000, 'salario'),
  tx('2025-12-20', 'gasto', 5_000_000, 'viajes'),
];

const tipos = (anio: number, hoy: string) => resumenDelAnio(DATOS, anio, hoy).map((t) => t.tipo);

describe('anioDelResumen', () => {
  it('abre en diciembre con el año en curso', () => expect(anioDelResumen('2026-12-02')).toBe(2026));
  it('el 30 de diciembre es el último día y el 31 se apaga', () => {
    expect(anioDelResumen('2026-12-30')).toBe(2026);
    expect(anioDelResumen('2026-12-31')).toBeNull();
  });
  it('no vuelve en enero ni febrero', () => {
    expect(anioDelResumen('2027-01-01')).toBeNull();
    expect(anioDelResumen('2027-02-28')).toBeNull();
  });
  it('fuera de temporada no hay resumen', () => expect(anioDelResumen('2026-07-10')).toBeNull());
});

describe('resumenDelAnio', () => {
  it('solo cuenta el año pedido', () => {
    const totales = resumenDelAnio(DATOS, 2026, '2026-12-02').find((t) => t.tipo === 'totales');
    expect(totales).toMatchObject({ totals: { ingresos: 6_000_000, gastos: 1_200_000, balance: 4_800_000 } });
  });

  it('arma la historia completa, de la intro al cierre', () => {
    expect(tipos(2026, '2026-12-02')).toEqual([
      'intro', 'movimientos', 'totales', 'topCategorias', 'meses', 'gastoMasGrande', 'diaFavorito', 'racha', 'personalidad', 'cierre',
    ]);
  });

  it('marca el mes más caro y el más tranquilo', () => {
    const meses = resumenDelAnio(DATOS, 2026, '2026-12-02').find((t) => t.tipo === 'meses');
    expect(meses).toMatchObject({ masCaro: { mes: '2026-03', cop: 1_000_000 }, masTranquilo: { mes: '2026-01', cop: 200_000 } });
  });

  it('encuentra el día de la semana en que más se gasta', () => {
    // 16 de enero, 6 y 13 de marzo de 2026 caen en viernes.
    const dia = resumenDelAnio(DATOS, 2026, '2026-12-02').find((t) => t.tipo === 'diaFavorito');
    expect(dia).toMatchObject({ dia: 'viernes', cop: 1_200_000, pct: 100 });
  });

  it('un año vacío no inventa tarjetas', () => {
    expect(tipos(2024, '2026-12-02')).toEqual(['intro', 'totales', 'cierre']);
  });
});

describe('personalidadDelAnio', () => {
  it('quien guarda 20% o más es Ahorrador', () => {
    expect(personalidadDelAnio({ ingresos: 100, gastos: 50, balance: 50, tasaAhorro: 50 }, []).clave).toBe('ahorrador');
  });
  it('quien gasta más de lo que entra es Intenso', () => {
    expect(personalidadDelAnio({ ingresos: 100, gastos: 150, balance: -50, tasaAhorro: -50 }, []).clave).toBe('intenso');
  });
});

describe('textoAnualParaCompartir', () => {
  it('resume el año en pocas líneas', () => {
    const texto = textoAnualParaCompartir(resumenDelAnio(DATOS, 2026, '2026-12-02'), (c) => c.toUpperCase());
    expect(texto).toContain('Mi 2026 en LukApp');
    expect(texto).toContain('El Ahorrador');
    expect(texto).toContain('VIAJES');
  });
});
