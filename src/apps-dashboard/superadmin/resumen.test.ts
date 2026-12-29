import { describe, expect, it } from 'vitest';
import { resumirUsuarios } from './resumen';
import type { Perfil } from './tipos';

const AHORA = new Date('2026-12-29T15:00:00Z');
const persona = (created_at: string, ultimo_acceso_at: string | null): Perfil => ({
  id: created_at, email: 'a@b.co', usuario: null, rol: 'usuario', rol_personalizado_id: null, created_at, ultimo_acceso_at,
});

describe('resumirUsuarios', () => {
  it('pone a cada persona en un solo grupo y cuenta como activos los de 30 días', () => {
    const r = resumirUsuarios([
      persona('2026-01-01T12:00:00Z', '2026-12-29T05:00:00Z'), // medianoche en Bogotá: hoy
      persona('2026-01-01T12:00:00Z', '2026-12-29T04:59:00Z'), // un minuto antes: ayer
      persona('2026-01-01T12:00:00Z', '2026-11-29T15:00:00Z'), // 30 días exactos
      persona('2026-01-01T12:00:00Z', '2026-11-29T14:59:59Z'),
      persona('2026-01-01T12:00:00Z', null),
    ], AHORA);
    expect(r.grupos).toEqual({ hoy: 1, semana: 1, mes: 1, dormidos: 1, nunca: 1 });
    expect(r.activos30).toBe(3);
    expect(r.total).toBe(5);
  });

  it('cuenta los nuevos por día de Bogotá y los compara con los 30 días anteriores', () => {
    const r = resumirUsuarios([
      persona('2026-12-30T03:00:00Z', null), // 10 p. m. del 29 en Bogotá
      persona('2026-11-30T12:00:00Z', null), // primer día del rango
      persona('2026-11-29T12:00:00Z', null), // periodo anterior
      persona('2026-10-30T12:00:00Z', null), // fuera de los dos
    ], AHORA);
    expect(r.nuevos30).toBe(2);
    expect(r.nuevosAntes).toBe(1);
    expect(r.nuevosPorDia).toHaveLength(30);
    expect(r.nuevosPorDia.at(-1)).toEqual({ fecha: '2026-12-29', nuevos: 1 });
  });

  it('sin usuarios no se rompe', () => {
    expect(resumirUsuarios([], AHORA)).toMatchObject({ total: 0, activos30: 0, nuevos30: 0 });
  });
});
