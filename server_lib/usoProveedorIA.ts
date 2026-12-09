export interface UsoTokensIA {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface CuotaProveedorIA {
  limiteTokensMinuto: number | null;
  tokensRestantesMinuto: number | null;
  limiteSolicitudesDia: number | null;
  solicitudesRestantesDia: number | null;
}

/**
 * Groq no envía el TPD en las cabeceras: solo RPD y TPM. Esta referencia es
 * la cuota pública del plan gratuito para los modelos que usa LukApp; se
 * etiqueta como referencia para no confundirla con una lectura de la cuenta.
 */
export const LIMITE_TOKENS_DIARIOS_REFERENCIA_GROQ_GRATIS = 200_000;

const numeroNoNegativo = (valor: unknown): number | null => {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? Math.round(numero) : null;
};

const usoDesdeCampos = (prompt: unknown, completion: unknown, total: unknown): UsoTokensIA | null => {
  const promptTokens = numeroNoNegativo(prompt);
  const completionTokens = numeroNoNegativo(completion);
  const totalTokens = numeroNoNegativo(total);
  if (promptTokens === null && completionTokens === null && totalTokens === null) return null;

  return {
    promptTokens: promptTokens ?? 0,
    completionTokens: completionTokens ?? 0,
    totalTokens: totalTokens ?? (promptTokens ?? 0) + (completionTokens ?? 0),
  };
};

/** Uso exacto devuelto por APIs compatibles con OpenAI, como Groq y DeepSeek. */
export const usoDesdeRespuestaChat = (respuesta: unknown): UsoTokensIA | null => {
  const uso = respuesta && typeof respuesta === 'object'
    ? (respuesta as { usage?: Record<string, unknown> }).usage
    : undefined;
  return usoDesdeCampos(uso?.prompt_tokens, uso?.completion_tokens, uso?.total_tokens);
};

export const usoDesdeRespuestaGemini = (respuesta: unknown): UsoTokensIA | null => {
  const uso = respuesta && typeof respuesta === 'object'
    ? (respuesta as { usageMetadata?: Record<string, unknown> }).usageMetadata
    : undefined;
  return usoDesdeCampos(uso?.promptTokenCount, uso?.candidatesTokenCount, uso?.totalTokenCount);
};

export const usoDesdeRespuestaClaude = (respuesta: unknown): UsoTokensIA | null => {
  const uso = respuesta && typeof respuesta === 'object'
    ? (respuesta as { usage?: Record<string, unknown> }).usage
    : undefined;
  return usoDesdeCampos(uso?.input_tokens, uso?.output_tokens, undefined);
};

/**
 * Groq entrega estos valores en cada respuesta. La cuota de tokens es por
 * minuto y la de solicitudes por día; nunca se presentan como una cuota diaria
 * inventada por LukApp.
 */
export const cuotaGroqDesdeCabeceras = (cabeceras: Headers): CuotaProveedorIA | null => {
  const cuota: CuotaProveedorIA = {
    limiteTokensMinuto: numeroNoNegativo(cabeceras.get('x-ratelimit-limit-tokens')),
    tokensRestantesMinuto: numeroNoNegativo(cabeceras.get('x-ratelimit-remaining-tokens')),
    limiteSolicitudesDia: numeroNoNegativo(cabeceras.get('x-ratelimit-limit-requests')),
    solicitudesRestantesDia: numeroNoNegativo(cabeceras.get('x-ratelimit-remaining-requests')),
  };
  return Object.values(cuota).some((valor) => valor !== null) ? cuota : null;
};

const MS_POR_MINUTO = 60_000;

export interface CuotaMinutoVigente {
  tokensRestantesMinuto: number | null;
  porcentajeUsado: number | null;
}

/**
 * Las cabeceras son una foto del instante de la respuesta, pero Groq repone
 * la cuota por minuto de forma continua (límite/60 tokens por segundo): un
 * minuto sin consultas basta para que vuelva a estar completa. Sin esta
 * proyección el panel repetía la última foto hasta la siguiente consulta.
 */
export const cuotaMinutoVigente = (
  cuota: (Pick<CuotaProveedorIA, 'limiteTokensMinuto' | 'tokensRestantesMinuto'> & { observadaEn: string }) | null,
  ahoraMs: number,
): CuotaMinutoVigente => {
  const limite = cuota?.limiteTokensMinuto;
  const restantes = cuota?.tokensRestantesMinuto ?? null;
  if (!cuota || !limite || restantes === null) {
    return { tokensRestantesMinuto: restantes, porcentajeUsado: null };
  }

  const observadaMs = Date.parse(cuota.observadaEn);
  // Un reloj del servidor por detrás de la fecha guardada no debe gastar cuota.
  const transcurridoMs = Number.isFinite(observadaMs) ? Math.max(0, ahoraMs - observadaMs) : MS_POR_MINUTO;
  const repuestos = limite * Math.min(transcurridoMs, MS_POR_MINUTO) / MS_POR_MINUTO;
  const vigentes = Math.min(limite, Math.round(Math.min(restantes, limite) + repuestos));

  return {
    tokensRestantesMinuto: vigentes,
    porcentajeUsado: Number((Math.max(0, 1 - vigentes / limite) * 100).toFixed(2)),
  };
};
