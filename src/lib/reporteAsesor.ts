/**
 * Reportar una respuesta de Luki. Lo usan la web y el servidor; Android tiene
 * la misma lista en dominio/ReporteAsesor.kt.
 *
 * Google Play pide que quien use una función de IA pueda reportar una respuesta
 * ofensiva sin salir de la app, y que ese reporte le llegue al equipo.
 */
export const MOTIVOS_REPORTE = [
  { clave: 'cifras', etiqueta: '🔢 Cifras equivocadas' },
  { clave: 'no_responde', etiqueta: '🤔 No respondió lo que pregunté' },
  { clave: 'ofensiva', etiqueta: '🚫 Ofensiva o inapropiada' },
  { clave: 'otro', etiqueta: '💬 Otra cosa' },
] as const;

export type MotivoReporte = (typeof MOTIVOS_REPORTE)[number]['clave'];

export const RUTA_REPORTE_ASESOR = '/api/asesor/reportes';
/** Guarda, cambia o quita el 👍 o 👎 de una respuesta ya guardada. */
export const rutaValoracion = (mensajeId: string): string => `/api/asesor/mensajes/${mensajeId}/valoracion`;
/** Con este nombre queda en la Auditoría. */
export const ACCION_REPORTE_ASESOR = 'Reportó una respuesta de Luki';

/** Tope de `registro_eventos.detalle` en la base. */
const MAX_DETALLE = 1000;
const MAX_PREGUNTA = 250;

export const esMotivoReporte = (valor: unknown): valor is MotivoReporte =>
  MOTIVOS_REPORTE.some((motivo) => motivo.clave === valor);

const cortar = (texto: string, maximo: number): string =>
  texto.length <= maximo ? texto : `${texto.slice(0, maximo - 1)}…`;

/** Lo que se lee en la Auditoría, o null si el reporte no trae lo mínimo. */
export const detalleDeReporte = (cuerpo: unknown): string | null => {
  const { motivo, pregunta, respuesta } = (cuerpo ?? {}) as Record<string, unknown>;
  const elegido = MOTIVOS_REPORTE.find((m) => m.clave === motivo);
  if (!elegido || typeof respuesta !== 'string' || !respuesta.trim()) return null;
  const hecha = typeof pregunta === 'string' && pregunta.trim() ? cortar(pregunta.trim(), MAX_PREGUNTA) : '(Luki habló primero)';
  return cortar(`Motivo: ${elegido.etiqueta}\nPregunta: ${hecha}\nRespuesta: ${respuesta.trim()}`, MAX_DETALLE);
};
