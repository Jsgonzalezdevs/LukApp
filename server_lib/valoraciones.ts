import { MOTIVOS_REPORTE, type MotivoReporte } from '../src/lib/reporteAsesor.ts';
import type { ClienteAdmin } from './nucleo.ts';

export const DIAS_VALORACIONES = 30;

export interface ResumenValoraciones {
  dias: number;
  utiles: number;
  noUtiles: number;
  /** Del más repetido al menos; los 👎 sin motivo no aparecen aquí. */
  motivos: { clave: MotivoReporte; etiqueta: string; veces: number }[];
}

const RE_UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const esIdMensaje = (valor: unknown): valor is string => typeof valor === 'string' && RE_UUID.test(valor);

/**
 * Pone, cambia o quita (`util: null`) la valoración de una respuesta. Devuelve
 * false si ese mensaje no existe, no es de esa persona o no lo escribió Luki.
 */
export const guardarValoracion = async (
  cliente: ClienteAdmin,
  userId: string,
  mensajeId: string,
  util: boolean | null,
  motivo: MotivoReporte | null = null,
): Promise<boolean> => {
  const { data, error } = await cliente.from('ia_mensajes')
    .update({ util, motivo_valoracion: util === false ? motivo : null, valorado_en: util === null ? null : new Date().toISOString() })
    .eq('id', mensajeId)
    .eq('usuario_id', userId)
    .eq('rol', 'assistant')
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
};

/** Solo totales: el panel no necesita saber quién valoró ni qué preguntó. */
export const resumirValoraciones = async (cliente: ClienteAdmin, ahora: Date = new Date()): Promise<ResumenValoraciones> => {
  const desde = new Date(ahora.getTime() - DIAS_VALORACIONES * 86_400_000).toISOString();
  // Se cuenta en la base: traer las filas se quedaría corto al pasar de mil.
  const contar = async (columna: 'util' | 'motivo_valoracion', valor: boolean | string): Promise<number> => {
    const { count, error } = await cliente.from('ia_mensajes')
      .select('id', { count: 'exact', head: true })
      .gte('valorado_en', desde)
      .eq(columna, valor);
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [utiles, noUtiles, ...veces] = await Promise.all([
    contar('util', true),
    contar('util', false),
    ...MOTIVOS_REPORTE.map(({ clave }) => contar('motivo_valoracion', clave)),
  ]);
  return {
    dias: DIAS_VALORACIONES,
    utiles,
    noUtiles,
    motivos: MOTIVOS_REPORTE.map((motivo, i) => ({ ...motivo, veces: veces[i] })).filter((m) => m.veces > 0).sort((a, b) => b.veces - a.veces),
  };
};
