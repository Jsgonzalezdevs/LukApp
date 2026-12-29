import { describe, expect, it } from 'vitest';
import { consultaPrevia, interpretarConsulta, redactarConsulta, resolverConsulta, type LibroConsulta, type MovimientoConsultable } from './consultaMovimientos';
import { CATEGORY_LABELS } from '../types';

const HOY = '2026-12-29'; // martes
const g = (occurredOn: string, amountCop: number, category: string, description: string, cuentaId: string | null = null, kind = 'gasto') =>
  ({ occurredOn, amountCop, category, description, cuentaId, kind }) as MovimientoConsultable;

const LIBRO: LibroConsulta = {
  movimientos: [
    g('2026-12-28', 30_000, 'comida', 'Rappi', 'nequi'),
    g('2026-12-23', 11_000, 'comida', 'RAPPI*COLOMBIA', 'visa'),
    g('2026-12-05', 90_000, 'comida', 'Almuerzo con Ana', 'visa'),
    g('2026-12-29', 7_000, 'transporte', 'Taxi', 'nequi'),
    g('2026-12-30', 5_000, 'transporte', 'Parqueadero', 'nequi'),
    g('2026-11-10', 50_000, 'comida', 'Rappi', 'nequi'),
    g('2026-11-30', 20_000, 'comida', 'Rappi', 'nequi'),
    g('2026-11-15', 200_000, 'p-mascotas', 'Veterinario', 'visa'),
    g('2026-10-10', 70_000, 'transporte', 'Uber', 'nequi'),
    g('2025-12-31', 400_000, 'entretenimiento', 'Fiesta', 'nequi'),
    g('2025-08-02', 80_000, 'comida', 'Restaurante', 'nequi'),
    g('2026-12-15', 3_000_000, 'ingreso', 'Nómina', 'nequi', 'ingreso'),
    g('2026-11-15', 2_500_000, 'ingreso', 'Nómina', 'nequi', 'ingreso'),
    g('2026-12-16', 999_000, 'transferencia', 'Rappi', 'nequi', 'transferencia'),
    g('2026-09-09', 15_000, 'mercado', 'MERCADOPAGO TIENDA', 'nequi'),
  ],
  categorias: [...Object.entries(CATEGORY_LABELS).map(([id, nombre]) => ({ id, nombre })), { id: 'p-mascotas', nombre: 'Mascotas' }],
  cuentas: [{ id: 'nequi', nombre: 'Nequi' }, { id: 'visa', nombre: 'Visa Bancolombia' }],
};

const totales = (pregunta: string, previas: string[] = []) => {
  const consulta = interpretarConsulta(pregunta, LIBRO, HOY, consultaPrevia(previas, LIBRO, HOY));
  return consulta && resolverConsulta(consulta, LIBRO, HOY).map(({ totalCop }) => totalCop);
};
const texto = (pregunta: string) => {
  const consulta = interpretarConsulta(pregunta, LIBRO, HOY)!;
  return redactarConsulta(consulta, resolverConsulta(consulta, LIBRO, HOY));
};

describe('batería de preguntas con cifra exacta', () => {
  it.each<[string, number[]]>([
    ['¿Cuánto llevo en Rappi?', [41_000]],
    ['cuanto he gastado en rappi este mes', [41_000]],
    ['¿Cuánto gasté en Rappi en noviembre?', [70_000]],
    ['¿Cuánto gasté en Rappi el mes pasado?', [70_000]],
    ['¿Cuánto gasté en comida?', [131_000]],
    ['¿Cuánto gasté en comida con Nequi este mes?', [30_000]],
    ['¿Cuánto gasté con la Visa este mes?', [101_000]],
    ['¿Cuánto pagué con la tarjeta Visa en noviembre?', [200_000]],
    ['¿Cuánto gasté en mascotas en noviembre?', [200_000]],
    ['¿Cuánto gasté la semana pasada?', [11_000]],
    ['¿Cuánto gasté esta semana?', [42_000]],
    ['¿Cuánto gasté en los últimos 7 días?', [48_000]],
    ['¿Cuánto gasté ayer?', [30_000]],
    ['¿Cuánto gasté hoy en taxis?', [7_000]],
    ['¿Cuánto gasté en octubre?', [70_000]],
    ['¿Cuánto gasté el 31 de diciembre?', [400_000]],
    ['¿Cuánto gasté el 10 de noviembre?', [50_000]],
    ['¿Cuánto gasté del 1 al 15 de noviembre?', [250_000]],
    ['¿Cuánto gasté en agosto de 2025?', [80_000]],
    ['¿Cuánto gasté el año pasado?', [480_000]],
    ['¿Cuánto gasté en Uber este año?', [70_000]],
    ['¿Cuánto gasté de octubre a noviembre?', [340_000]],
    ['¿Cuánto gasté en los últimos 3 meses en Rappi?', [111_000]],
    ['¿Cuánto he gastado en Rappi en todo mi historial?', [111_000]],
    ['¿Cuánto me entró en noviembre?', [2_500_000]],
    ['¿Cuáles fueron mis ingresos este mes?', [3_000_000]],
    ['¿Cuánto gasté en Rappi y taxi este mes?', [41_000, 7_000]],
    ['¿Cuánto gasté en Rappi en noviembre y diciembre?', [70_000, 41_000]],
    ['¿Cuánto gasté en Rappi este mes comparado con el mes pasado?', [70_000, 41_000]],
    ['¿Cuánto gasté este mes y el pasado?', [270_000, 143_000]],
    ['¿Cuánto gasté el lunes?', [30_000]],
    ['¿Cuánto gasté esta quincena?', [53_000]],
    ['¿Cuánto gasté en Mercado Pago en septiembre?', [15_000]],
    ['¿Cuánto gasté el fin de semana?', [0]],
    ['¿Cuánto gasté el fin de semana en Rappi y Uber?', [0, 0]],
    ['¿Cuánto gasté el 28?', [30_000]],
    ['¿Cuánto gasté el 30?', [20_000]],
    ['¿Cuánto gasté en agosto del año pasado?', [80_000]],
    ['¿Cuánto llevo en Rappi en lo que va del mes?', [41_000]],
    ['¿Cuánto llevo gastado en Uber en lo corrido del año?', [70_000]],
    ['¿Cuánto gasté desde el 23 de diciembre?', [48_000]],
    ['¿Cuánto llevo en Rappi hasta hoy?', [41_000]],
    ['¿Cuánto gasté la última quincena?', [90_000]],
    ['¿Cuáles son mis gastos del mes?', [143_000]],
    ['¿Cuánto gasté en Netflix?', [0]],
  ])('%s', (pregunta, esperado) => {
    expect(totales(pregunta)).toEqual(esperado);
  });
});

describe('seguimientos', () => {
  it.each<[string[], string, number[] | null]>([
    [['¿Cuánto llevo en Rappi?'], '¿Y el mes pasado?', [70_000]],
    [['¿Cuánto llevo en Rappi?', '¿Y el mes pasado?'], '¿y en octubre?', [0]],
    [['¿Cuánto gasté en Rappi en noviembre?'], '¿y en mascotas?', [200_000]],
    [['¿Cuánto gasté en Rappi en noviembre?'], '¿Y los ingresos?', [2_500_000]],
    [['¿Cuánto llevo en Rappi?'], '¿Cuánto gasté el mes pasado?', [270_000]],
    [['¿Cuánto llevo en Rappi?', '¿Cómo creo una meta?'], '¿Y el mes pasado?', null],
    [['¿Cuánto llevo en Rappi?'], '¿y entonces?', null],
    [['¿Cuánto llevo en Rappi?'], '¿y cómo lo bajo?', null],
    [[], '¿Y el mes pasado?', null],
  ])('%j → %s', (previas, pregunta, esperado) => {
    expect(totales(pregunta, previas)).toEqual(esperado);
  });
});

describe('lo que no es una suma', () => {
  it.each([
    'Gasté 20 mil en taxi', '¿Cuánto tengo en Nequi?', '¿Cuánto llevo en Nequi?', '¿Cuánto puedo gastar?', '¿Cuánto me queda este mes?',
    '¿Cuánto debo?', 'hola', '¿Qué pasa si gasto 100 mil?', '¿Cuánto llevo ahorrado?', '¿Cuánto gané y cuánto gasté?', '¿Cuánto gasté y gané?', 'ayer pagué el arriendo',
  ])('%s', (pregunta) => {
    expect(interpretarConsulta(pregunta, LIBRO, HOY)).toBeNull();
  });

  it.each(['¿Cuánto gasté antes de noviembre?', '¿Cuánto gasté sin contar el arriendo?', '¿Cuánto gasté en los primeros 10 días de diciembre?', '¿Cuál fue mi gasto más grande en noviembre?', '¿Cuánto gasté en promedio en comida?', '¿Por qué gasté tanto en comida?', '¿Cuánto gasté en el viaje familiar romántico a Cartagena?'])(
    'pasa a la IA lo que pide más que sumar: %s', (pregunta) => {
      expect(interpretarConsulta(pregunta, LIBRO, HOY)?.pideAnalisis).toBe(true);
    });
});

describe('redacción', () => {
  it('compara un mes a medias con el mismo tramo del anterior', () => {
    // El Rappi del 30 de noviembre queda por fuera: hoy es 29.
    expect(texto('¿Cuánto llevo en Rappi?')).toBe('Gastaste **$41.000** en **Rappi** este mes, en 2 movimientos.\n\nSon **$9.000 menos** que a la misma altura de noviembre ($50.000).\n\nEl más grande: $30.000 en Rappi, el 28 de diciembre.');
  });
  it('dice que no encontró y ofrece lo que sí hay', () => {
    expect(texto('¿Cuánto gasté en Netflix?')).toBe('No encontré gastos en **Netflix** este mes.');
    expect(texto('¿Cuánto gasté en Uber?')).toContain('En todo tu historial van **$70.000** en 1 movimiento.');
  });
  it('avisa cuando sumó la categoría en vez de la palabra', () => {
    expect(texto('¿Cuánto gasté en domicilios?')).toMatch(/en \*\*Comida\*\*[\s\S]*No vi «domicilios»/);
  });
  it('sin tema dice en qué se fue', () => {
    expect(texto('¿En qué se me fue la plata en noviembre?')).toContain('Donde más se fue: Mascotas $200.000, Comida $70.000.');
  });
});

describe('bordes del calendario', () => {
  const rango = (pregunta: string, hoy: string) => {
    const [{ desde, hasta, previo }] = interpretarConsulta(pregunta, LIBRO, hoy)!.rangos;
    return [desde, hasta, previo?.desde, previo?.hasta];
  };
  it('cruza el año y respeta los meses cortos', () => {
    expect(rango('¿Cuánto gasté el mes pasado?', '2027-01-05')).toEqual(['2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30']);
    expect(rango('¿Cuánto gasté este mes?', '2026-03-30')).toEqual(['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28']);
    expect(rango('¿Cuánto gasté la semana pasada?', '2027-01-03')).toEqual(['2026-12-21', '2026-12-27', '2026-12-14', '2026-12-20']);
    expect(rango('¿Cuánto gasté en noviembre?', '2027-01-03').slice(0, 2)).toEqual(['2026-11-01', '2026-11-30']);
    expect(rango('¿Cuánto gasté la quincena pasada?', '2027-01-03').slice(0, 2)).toEqual(['2026-12-16', '2026-12-31']);
  });
});
