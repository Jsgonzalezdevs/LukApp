import { describe, expect, it } from 'vitest';
import {
  MAX_CARACTERES_CONTEXTO_ASESOR,
  MAX_CARACTERES_MENSAJE_HISTORIAL,
  MAX_TOKENS_RESPUESTA_ASESOR,
  PRESUPUESTO_TOKENS_ASESOR,
  caracteresContextoDisponibles,
  acotarHistorialAsesor,
  armarExpediente,
  compactarParaIA,
  insightsSiguenVigentes,
  recortarConMuestras,
} from './presupuestoAsesor';

describe('presupuesto del Asesor', () => {
  it('conserva el inicio y el final de un contexto que supera el presupuesto', () => {
    const texto = `inicio-${'a'.repeat(130)}-final`;
    const resultado = recortarConMuestras(texto, 100);

    expect(resultado).toHaveLength(100);
    expect(resultado).toContain('inicio-');
    expect(resultado).toContain('-final');
    expect(resultado).toContain('detalle omitido');
  });

  it('solo deja los últimos mensajes y acota cada uno', () => {
    const resultado = acotarHistorialAsesor(Array.from({ length: 6 }, (_, indice) => ({
      role: indice % 2 === 0 ? 'user' : 'assistant',
      text: `${indice}-${'x'.repeat(MAX_CARACTERES_MENSAJE_HISTORIAL + 100)}`,
    })));

    expect(resultado).toHaveLength(4);
    expect(resultado[0].content.startsWith('2-')).toBe(true);
    expect(resultado[3].content.startsWith('5-')).toBe(true);
    expect(resultado.every((mensaje) => mensaje.content.length <= MAX_CARACTERES_MENSAJE_HISTORIAL)).toBe(true);
  });
});

describe('caracteresContextoDisponibles', () => {
  it('le da al expediente solo lo que sobra dentro de la cuota de Groq', () => {
    const fijos = 10_000;
    const contexto = caracteresContextoDisponibles(fijos);
    const tokensEstimados = (fijos + contexto) / 3.2 + MAX_TOKENS_RESPUESTA_ASESOR;
    expect(tokensEstimados).toBeLessThanOrEqual(PRESUPUESTO_TOKENS_ASESOR);
    expect(contexto).toBeLessThan(MAX_CARACTERES_CONTEXTO_ASESOR);
  });

  it('sin historial ni documentos conserva el expediente completo', () => {
    expect(caracteresContextoDisponibles(2_000)).toBe(MAX_CARACTERES_CONTEXTO_ASESOR);
  });

  it('nunca deja al modelo sin expediente', () => {
    expect(caracteresContextoDisponibles(100_000)).toBe(2_000);
  });
});

describe('una consulta deja aire en la cuota por minuto', () => {
  it('el presupuesto del Asesor no pasa del 70 % de los 8.000 tokens de Groq gratis', () => {
    expect(PRESUPUESTO_TOKENS_ASESOR).toBeLessThanOrEqual(8_000 * 0.7);
  });
});

describe('compactarParaIA', () => {
  it('conserva los extremos de una serie larga', () => {
    const serie = Array.from({ length: 40 }, (_, i) => i);
    expect(compactarParaIA(serie)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 32, 33, 34, 35, 36, 37, 38, 39]);
  });
});

describe('insightsSiguenVigentes', () => {
  const ahora = Date.parse('2026-11-27T12:00:00Z');
  it('reutiliza un análisis de hace un par de horas', () => {
    expect(insightsSiguenVigentes('2026-11-27T10:00:00Z', ahora)).toBe(true);
  });
  it('pide uno nuevo cuando ya pasó la vigencia', () => {
    expect(insightsSiguenVigentes('2026-11-27T05:00:00Z', ahora)).toBe(false);
  });
  it('no confía en fechas vacías, inválidas o futuras', () => {
    expect(insightsSiguenVigentes(null, ahora)).toBe(false);
    expect(insightsSiguenVigentes('ayer', ahora)).toBe(false);
    expect(insightsSiguenVigentes('2026-11-28T00:00:00Z', ahora)).toBe(false);
  });
});

describe('armarExpediente', () => {
  const lista = (n: number, base: Record<string, unknown>) => Array.from({ length: n }, (_, i) => ({ ...base, nombre: `Elemento largo número ${i}`, montoCop: 1_000_000 - i }));
  const perfil = {
    saldosHoy: { totalCop: 987_654, cuentas: lista(30, { tipo: 'cuenta' }), deudas: lista(10, { tipo: 'tarjeta' }) },
    presupuestos: lista(25, {}),
    metas: lista(20, { cuenta: null }),
    cuentas: [{ id: 'interno-1', nombre: 'Viva', archivada: false, metaCop: null }, { id: 'interno-2', nombre: 'Archivada', archivada: true }],
    historialCompleto: {
      porMes: Array.from({ length: 40 }, (_, i) => ({ mes: `${2023 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, gastosCop: i })),
      gastosPorCategoriaPorMes: { '2026-03': lista(8, {}), '2026-04': [{ clave: 'Comida de abril', montoCop: 321_000 }] },
      gastosPorCategoria: lista(20, {}),
    },
    actividadDetalladaReciente: Array.from({ length: 180 }, (_, i) => ({ fecha: '2026-04-01', descripcion: `mov-${i}`, montoCop: i })),
  };

  it.each([2_000, 3_500, 6_000, 12_000])('con %i caracteres es JSON válido, cabe y conserva lo esencial', (maximo) => {
    const texto = armarExpediente(perfil, maximo);
    expect(texto.length).toBeLessThanOrEqual(maximo);
    const leido = JSON.parse(texto);
    expect(leido.saldosHoy.totalCop).toBe(987_654);
    expect(leido.presupuestos.length).toBeGreaterThan(0);
    expect(leido.gastosPorCategoriaDelMes).toEqual({ mes: '2026-04', categorias: [{ clave: 'Comida de abril', montoCop: 321_000 }] });
    // El mes más reciente nunca se pierde.
    expect(leido.porMes[0].mes).toBe('2026-04');
  });

  it('manda los movimientos recientes y no los viejos, sin cuentas archivadas ni ids', () => {
    const texto = armarExpediente(perfil, 12_000);
    expect(texto).toContain('mov-0');
    expect(texto).not.toContain('mov-179');
    expect(texto).not.toContain('Archivada');
    expect(texto).not.toContain('interno-1');
  });

  it('aguanta un perfil vacío', () => {
    expect(armarExpediente({}, 2_000)).toBe('{}');
  });
});
