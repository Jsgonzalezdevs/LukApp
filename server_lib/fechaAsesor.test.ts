import { describe, expect, it } from 'vitest';
import { contextoFechaIA } from './fechaAsesor';

describe('contextoFechaIA', () => {
  it('dice el día de la semana, la fecha y cuánto queda del mes', () => {
    const texto = contextoFechaIA(new Date('2026-12-29T17:00:00Z'));
    expect(texto).toMatch(/martes,? 29 de diciembre de 2026/);
    expect(texto).toContain('(2026-12-29)');
    expect(texto).toContain('quedan 2 días');
    expect(texto).toContain('«el mes pasado» es 2026-11');
  });

  it('de noche sigue en el día de Colombia aunque en UTC ya sea mañana', () => {
    // 8 p. m. del 30 de noviembre en Bogotá: en UTC ya es diciembre.
    const texto = contextoFechaIA(new Date('2026-12-01T01:00:00Z'));
    expect(texto).toContain('(2026-11-30)');
    expect(texto).toContain('hoy es el último día del mes');
    expect(texto).toContain('«Este mes» es 2026-11');
    expect(texto).not.toContain('incompleto');
  });

  it('cambia de día a la medianoche de Colombia y cruza el año', () => {
    expect(contextoFechaIA(new Date('2027-01-01T04:59:00Z'))).toContain('(2026-12-31)');
    const enero = contextoFechaIA(new Date('2027-01-01T05:00:00Z'));
    expect(enero).toContain('(2027-01-01)');
    expect(enero).toContain('quedan 30 días');
    expect(enero).toContain('«el mes pasado» es 2026-12');
  });

  it('cuenta bien febrero, también en bisiesto', () => {
    expect(contextoFechaIA(new Date('2027-02-27T17:00:00Z'))).toContain('queda 1 día');
    expect(contextoFechaIA(new Date('2028-02-27T17:00:00Z'))).toContain('quedan 2 días');
  });
});
