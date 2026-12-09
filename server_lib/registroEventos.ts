/**
 * Registro de eventos del lado de la API: cada escritura que sale bien queda
 * como actividad y cada respuesta fallida (4xx/5xx) queda como error, con el
 * mensaje que se le devolvió a la app.
 *
 * Cuesta casi nada:
 *   * No se espera a la base de datos: las filas se juntan en memoria y se
 *     insertan en lote cada 5 s (o al llegar a 50), en una sola petición.
 *   * Las lecturas que salen bien no se anotan.
 *   * Si Supabase no responde o la tabla aún no existe, se descarta el lote.
 *
 * Nunca se guarda el cuerpo de la petición: solo método, ruta, código, tiempo
 * y, si falló, el texto de error que ya veía la app.
 */
import type express from 'express';
import { clienteAdmin } from './nucleo.ts';

export interface FilaEventoServidor {
  tipo: 'actividad' | 'error';
  origen: 'servidor';
  usuario_id: string | null;
  usuario_email: string | null;
  accion: string;
  ruta: string;
  estado: number;
  duracion_ms: number;
  veces: number;
  detalle: string | null;
  version_app: string | null;
}

const INTERVALO_MS = 5_000;
const MAX_LOTE = 50;
/** Si Supabase se cae, la cola no crece sin fin en la memoria de Render. */
const MAX_COLA = 1_000;

/** Rutas que no dicen nada o que se llaman todo el tiempo. */
const IGNORADAS = [
  /^\/api\/salud$/,
  /^\/api\/registro-eventos/,
  /^\/api\/visita$/,
  /^\/api\/rendimiento$/,
];

/** Nombres legibles de las escrituras más comunes; las demás salen como «POST /api/…». */
const NOMBRES: [RegExp, string][] = [
  [/^POST \/api\/asesor-ia(\/respaldo-local)?$/, 'Preguntó al asesor IA'],
  [/^POST \/api\/finanzas-insights-ia$/, 'Pidió análisis IA de sus finanzas'],
  [/^POST \/api\/asesor\/conversaciones$/, 'Abrió conversación con el asesor'],
  [/^POST \/api\/asesor\/mensajes$/, 'Guardó mensaje del asesor'],
  [/^DELETE \/api\/asesor\/memoria\/:id$/, 'Borró un recuerdo del asesor'],
  [/^POST \/api\/transcribir$/, 'Registró por voz'],
  [/^POST \/api\/analizar-extracto$/, 'Subió un extracto bancario'],
  [/^POST \/api\/registrar-ultimo-acceso$/, 'Abrió la app'],
  [/^POST \/api\/mi-cuenta\/eliminar$/, 'Eliminó su cuenta'],
  [/^POST \/api\/mi-cuenta\/contrasena-cambiada$/, 'Cambió su contraseña'],
  [/^POST \/api\/mi-cuenta\/apodo$/, 'Cambió su apodo'],
  [/^POST \/api\/atajos\/llave$/, 'Creó una llave de atajo'],
  [/^POST \/api\/atajos\/revocar$/, 'Revocó una llave de atajo'],
  [/^POST \/api\/atajo\/movimiento$/, 'Registró un movimiento desde un atajo'],
  [/^POST \/api\/racha\/avisos$/, 'Cambió los avisos de racha'],
  [/^POST \/api\/pagos\/wompi\/checkout$/, 'Abrió el pago con Wompi'],
  [/^POST \/api\/pagos\/wompi\/webhook$/, 'Wompi notificó un pago'],
  [/^POST \/api\/pagos\/google\/verificar$/, 'Verificó una compra de Google Play'],
  [/^POST \/api\/pagos\/google\/notificaciones$/, 'Google Play notificó una compra'],
  [/^POST \/api\/comprobantes-correo\/webhook$/, 'Llegó un comprobante por correo'],
  [/^POST \/api\/mi-plan\/regalo-premium\/:id\/visto$/, 'Vio su regalo Premium'],
];

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Quita la query y cambia los ids por `:id`, para que rutas iguales se agrupen. */
export const normalizarRuta = (ruta: string): string =>
  (ruta.split('?')[0] ?? '').replace(UUID, ':id').replace(/\/\d+(?=\/|$)/g, '/:id');

export const nombreDeAccion = (metodo: string, ruta: string): string => {
  const clave = `${metodo} ${ruta}`;
  for (const [patron, nombre] of NOMBRES) if (patron.test(clave)) return nombre;
  return clave;
};

/**
 * Quién llamó, leído del JWT sin verificar. Es solo para mostrar: cuando la
 * ruta devuelve 401/403 el token no era bueno y no se le atribuye a nadie.
 */
export const identidadDeToken = (cabecera: string | undefined): { id: string; email: string | null } | null => {
  const token = cabecera?.replace(/^Bearer\s+/i, '');
  const carga = token?.split('.')[1];
  if (!carga) return null;
  try {
    const json = JSON.parse(Buffer.from(carga, 'base64url').toString('utf8')) as { sub?: unknown; email?: unknown; role?: unknown };
    if (json.role !== 'authenticated' || typeof json.sub !== 'string') return null;
    return { id: json.sub, email: typeof json.email === 'string' ? json.email : null };
  } catch {
    return null;
  }
};

let cola: FilaEventoServidor[] = [];
let temporizador: ReturnType<typeof setTimeout> | null = null;

const vaciar = async () => {
  temporizador = null;
  if (cola.length === 0) return;
  const lote = cola;
  cola = [];
  const cliente = clienteAdmin();
  if (!cliente) return;
  try {
    const { error } = await cliente.from('registro_eventos').insert(lote);
    if (error) console.error('[registro-eventos] No se pudo guardar el lote:', error.message);
  } catch (error) {
    console.error('[registro-eventos] No se pudo guardar el lote:', error instanceof Error ? error.message : error);
  }
};

export const anotarEventoServidor = (fila: FilaEventoServidor): void => {
  const ultima = cola[cola.length - 1];
  if (
    ultima
    && ultima.tipo === fila.tipo
    && ultima.accion === fila.accion
    && ultima.ruta === fila.ruta
    && ultima.estado === fila.estado
    && ultima.usuario_id === fila.usuario_id
  ) {
    ultima.veces = Math.min(ultima.veces + 1, 10_000);
    return;
  }
  if (cola.length >= MAX_COLA) return;
  cola.push(fila);
  if (cola.length >= MAX_LOTE) void vaciar();
  else if (!temporizador) {
    temporizador = setTimeout(() => void vaciar(), INTERVALO_MS);
    temporizador.unref?.();
  }
};

/** Para que una ruta deje el motivo de un 500 que no pasó por `res.json`. */
export const MOTIVO_ERROR = 'motivoErrorRegistro';

/**
 * Va antes de las rutas. Mira la respuesta cuando ya salió (`finish`), así que
 * no le suma tiempo a nadie.
 */
export const middlewareRegistroEventos = (version: string | null) =>
  (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const rutaOriginal = req.originalUrl.split('?')[0] ?? '';
    if (!rutaOriginal.startsWith('/api/') || IGNORADAS.some((p) => p.test(rutaOriginal)) || req.method === 'OPTIONS') {
      return next();
    }
    const inicio = Date.now();

    // Se guarda el `error` que la ruta le contesta a la app, sin el resto del cuerpo.
    const jsonOriginal = res.json.bind(res);
    res.json = (cuerpo: unknown) => {
      if (res.statusCode >= 400 && cuerpo && typeof cuerpo === 'object' && 'error' in cuerpo) {
        const texto = (cuerpo as { error: unknown }).error;
        if (typeof texto === 'string') res.locals[MOTIVO_ERROR] = texto;
      }
      return jsonOriginal(cuerpo);
    };

    res.on('finish', () => {
      const estado = res.statusCode;
      const fallo = estado >= 400;
      if (!fallo && req.method === 'GET') return;
      const ruta = normalizarRuta(rutaOriginal);
      const identidad = estado === 401 || estado === 403 ? null : identidadDeToken(req.headers.authorization);
      const motivo = res.locals[MOTIVO_ERROR];
      anotarEventoServidor({
        tipo: fallo ? 'error' : 'actividad',
        origen: 'servidor',
        usuario_id: identidad?.id ?? null,
        usuario_email: identidad?.email ?? null,
        accion: fallo ? `Falló: ${nombreDeAccion(req.method, ruta)}` : nombreDeAccion(req.method, ruta),
        ruta,
        estado,
        duracion_ms: Date.now() - inicio,
        veces: 1,
        detalle: typeof motivo === 'string' ? motivo.slice(0, 1000) : null,
        version_app: version,
      });
    });
    return next();
  };

/** Va después de las rutas: deja el mensaje de una excepción y sigue al manejador de Express. */
export const capturarExcepcionRuta = (
  error: unknown,
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) => {
  res.locals[MOTIVO_ERROR] = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  next(error);
};

/** Solo para pruebas. */
export const colaServidorParaPruebas = () => cola;
export const reiniciarColaServidor = () => {
  cola = [];
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
};
