import { describe, expect, it } from 'vitest';
import {
  cuotaGroqDesdeCabeceras,
  cuotaMinutoVigente,
  LIMITE_TOKENS_DIARIOS_REFERENCIA_GROQ_GRATIS,
  usoDesdeRespuestaChat,
  usoDesdeRespuestaClaude,
  usoDesdeRespuestaGemini,
} from './usoProveedorIA';

describe('uso del proveedor de IA', () => {
  it('expone la referencia diaria publicada para el plan gratuito de Groq', () => {
    expect(LIMITE_TOKENS_DIARIOS_REFERENCIA_GROQ_GRATIS).toBe(200_000);
  });

  it('conserva el uso real entregado por Groq', () => {
    expect(usoDesdeRespuestaChat({
      usage: { prompt_tokens: 76, completion_tokens: 20, total_tokens: 96 },
    })).toEqual({ promptTokens: 76, completionTokens: 20, totalTokens: 96 });
  });

  it('normaliza las respuestas de Gemini y Claude', () => {
    expect(usoDesdeRespuestaGemini({
      usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 8, totalTokenCount: 20 },
    })).toEqual({ promptTokens: 12, completionTokens: 8, totalTokens: 20 });
    expect(usoDesdeRespuestaClaude({
      usage: { input_tokens: 12, output_tokens: 8 },
    })).toEqual({ promptTokens: 12, completionTokens: 8, totalTokens: 20 });
  });

  it('lee los límites reales de Groq sin confundir minuto y día', () => {
    const cabeceras = new Headers({
      'x-ratelimit-limit-tokens': '8000',
      'x-ratelimit-remaining-tokens': '7900',
      'x-ratelimit-limit-requests': '1000',
      'x-ratelimit-remaining-requests': '999',
    });

    expect(cuotaGroqDesdeCabeceras(cabeceras)).toEqual({
      limiteTokensMinuto: 8000,
      tokensRestantesMinuto: 7900,
      limiteSolicitudesDia: 1000,
      solicitudesRestantesDia: 999,
    });
  });

  it('no convierte cabeceras ausentes en una cuota de cero', () => {
    expect(cuotaGroqDesdeCabeceras(new Headers())).toBeNull();
  });
});

describe('cuota por minuto vigente', () => {
  const observadaEn = '2026-12-09T15:24:17.000Z';
  const observadaMs = Date.parse(observadaEn);
  const cuota = { limiteTokensMinuto: 8000, tokensRestantesMinuto: 5095, observadaEn };

  it('en el instante de la lectura repite lo que dijo el proveedor', () => {
    expect(cuotaMinutoVigente(cuota, observadaMs)).toEqual({ tokensRestantesMinuto: 5095, porcentajeUsado: 36.31 });
  });

  it('repone límite/60 tokens por segundo mientras no haya consultas', () => {
    // 10 s a 8000/60 tokens por segundo son 1333 tokens repuestos.
    expect(cuotaMinutoVigente(cuota, observadaMs + 10_000)).toEqual({ tokensRestantesMinuto: 6428, porcentajeUsado: 19.65 });
  });

  it('un minuto después de la última consulta la cuota está completa', () => {
    expect(cuotaMinutoVigente(cuota, observadaMs + 60_000)).toEqual({ tokensRestantesMinuto: 8000, porcentajeUsado: 0 });
    expect(cuotaMinutoVigente(cuota, observadaMs + 3_600_000)).toEqual({ tokensRestantesMinuto: 8000, porcentajeUsado: 0 });
  });

  it('una cuota agotada se repone igual, sin pasar del límite', () => {
    const agotada = { ...cuota, tokensRestantesMinuto: 0 };
    expect(cuotaMinutoVigente(agotada, observadaMs)).toEqual({ tokensRestantesMinuto: 0, porcentajeUsado: 100 });
    expect(cuotaMinutoVigente(agotada, observadaMs + 30_000)).toEqual({ tokensRestantesMinuto: 4000, porcentajeUsado: 50 });
  });

  it('un reloj atrasado no gasta cuota que nadie consumió', () => {
    expect(cuotaMinutoVigente(cuota, observadaMs - 5_000)).toEqual({ tokensRestantesMinuto: 5095, porcentajeUsado: 36.31 });
  });

  it('sin límite o sin lectura no inventa un porcentaje', () => {
    expect(cuotaMinutoVigente(null, observadaMs)).toEqual({ tokensRestantesMinuto: null, porcentajeUsado: null });
    expect(cuotaMinutoVigente({ ...cuota, limiteTokensMinuto: null }, observadaMs)).toEqual({ tokensRestantesMinuto: 5095, porcentajeUsado: null });
    expect(cuotaMinutoVigente({ ...cuota, tokensRestantesMinuto: null }, observadaMs)).toEqual({ tokensRestantesMinuto: null, porcentajeUsado: null });
  });
});
