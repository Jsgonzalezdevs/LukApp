import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MOTIVOS_REPORTE, detalleDeReporte } from './reporteAsesor';

describe('detalleDeReporte', () => {
  it('junta motivo, pregunta y respuesta', () => {
    expect(detalleDeReporte({ motivo: 'cifras', pregunta: '¿cuánto tengo?', respuesta: 'Tienes $10.' }))
      .toBe('Motivo: 🔢 Cifras equivocadas\nPregunta: ¿cuánto tengo?\nRespuesta: Tienes $10.');
  });

  it('acepta una respuesta que nadie preguntó', () => {
    expect(detalleDeReporte({ motivo: 'otro', respuesta: 'Hola' })).toContain('(Luki habló primero)');
  });

  it('cabe en la columna aunque el chat sea largo', () => {
    const detalle = detalleDeReporte({ motivo: 'ofensiva', pregunta: 'p'.repeat(5000), respuesta: 'r'.repeat(5000) })!;
    expect(detalle.length).toBe(1000);
    expect(detalle).toContain('Respuesta: rrr');
  });

  it('rechaza un motivo desconocido o una respuesta vacía', () => {
    expect(detalleDeReporte({ motivo: 'x', respuesta: 'Hola' })).toBeNull();
    expect(detalleDeReporte({ motivo: 'otro', respuesta: '  ' })).toBeNull();
    expect(detalleDeReporte(undefined)).toBeNull();
  });

  it('Android ofrece los mismos motivos', () => {
    const kotlin = readFileSync('apps/android/app/src/main/java/app/lukapp/dominio/ReporteAsesor.kt', 'utf8');
    const deAndroid = [...kotlin.matchAll(/\("([a-z_]+)", "([^"]+)"\)/g)].map(([, clave, etiqueta]) => ({ clave, etiqueta }));
    expect(deAndroid).toEqual(MOTIVOS_REPORTE);
  });
});
