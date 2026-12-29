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
import { identidadVerificada } from './identidadesVerificadas.ts';
import {
  CABECERA_CLIENTE,
  CABECERA_VERSION,
  type ClienteApp,
  clienteDeUserAgent,
  esClienteApp,
  esVersionApp,
  versionDeUserAgent,
} from '../src/lib/clienteApp.ts';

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
  /**
   * La versión de la app que hizo la petición. Si la app no la dice, la del
   * servidor con «api-» delante, para que nadie la tome por la de la persona.
   */
  version_app: string | null;
  /** Qué app hizo la petición: ver src/lib/clienteApp.ts. */
  dispositivo: string | null;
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
  // El reporte de una respuesta de Luki ya se guarda a sí mismo, con su texto.
  /^\/api\/asesor\/reportes$/,
  // Llega uno por cada «entregado» y «leído»; la ruta anota lo que importa.
  /^\/api\/whatsapp\/webhook$/,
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
  [/^POST \/api\/whatsapp\/codigo$/, 'Pidió un código para WhatsApp'],
  [/^POST \/api\/whatsapp\/desconectar$/, 'Desconectó su WhatsApp'],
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

let cola: FilaEventoServidor[] = [];
let temporizador: ReturnType<typeof setTimeout> | null = null;

/** Correos ya buscados, para no preguntarle a Auth por el mismo usuario en cada lote. */
const correos = new Map<string, string | null>();
const MAX_CORREOS = 500;

/**
 * Pone el correo a las filas que traen usuario pero no correo.
 *
 * Pasa con las rutas sin sesión de Supabase, como la del atajo: la ruta sabe
 * de quién es la llave, pero no tiene un JWT de donde leer el correo. Se busca
 * aquí, al guardar el lote, y no en la ruta, para no hacer esperar al teléfono.
 * Si la búsqueda falla, la fila se guarda igual, con el id y sin correo.
 */
export const completarCorreos = async (
  lote: FilaEventoServidor[],
  buscarCorreo: (usuarioId: string) => Promise<string | null>,
): Promise<void> => {
  const faltan = [...new Set(lote.filter((f) => f.usuario_id && !f.usuario_email).map((f) => f.usuario_id!))];
  await Promise.all(faltan.filter((id) => !correos.has(id)).map(async (id) => {
    try {
      if (correos.size >= MAX_CORREOS) correos.clear();
      correos.set(id, await buscarCorreo(id));
    } catch {
      // Sin correo esta vez; se vuelve a intentar en el próximo lote.
    }
  }));
  for (const fila of lote) {
    if (fila.usuario_id && !fila.usuario_email) fila.usuario_email = correos.get(fila.usuario_id) ?? null;
  }
};

const vaciar = async () => {
  temporizador = null;
  if (cola.length === 0) return;
  const lote = cola;
  cola = [];
  const cliente = clienteAdmin();
  if (!cliente) return;
  try {
    await completarCorreos(lote, async (id) => {
      const { data } = await cliente.auth.admin.getUserById(id);
      return data.user?.email ?? null;
    });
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
    && ultima.detalle === fila.detalle
    && ultima.dispositivo === fila.dispositivo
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

/**
 * Qué app hizo la petición. La cabecera que manda la web dice además si está
 * instalada como PWA; sin ella (o con un valor desconocido) queda lo que diga
 * el User-Agent.
 */
export const clienteDePeticion = (req: Pick<express.Request, 'get'>): ClienteApp | null => {
  const declarado = req.get(CABECERA_CLIENTE);
  return esClienteApp(declarado) ? declarado : clienteDeUserAgent(req.get('user-agent'));
};

/** La versión de la app según su cabecera o, en la de Play, su User-Agent. */
export const versionDePeticion = (req: Pick<express.Request, 'get'>, versionServidor: string | null): string | null => {
  const declarada = req.get(CABECERA_VERSION);
  if (esVersionApp(declarada)) return declarada;
  return versionDeUserAgent(req.get('user-agent')) ?? (versionServidor ? `api-${versionServidor}` : null);
};

/** Para que una ruta deje el motivo de un 500 que no pasó por `res.json`. */
export const MOTIVO_ERROR = 'motivoErrorRegistro';

/**
 * Para que una ruta que no usa la sesión de Supabase diga de quién fue la
 * petición: `{ id, email }`, con `email` en null si no lo sabe. La del atajo se
 * autentica con su llave, así que sin esto todo lo suyo salía «Sin sesión».
 */
export const QUIEN_REGISTRO = 'quienRegistro';

/**
 * Contexto que va a la Auditoría pero NO a quien llamó. Se agrega debajo del
 * error que vio la app. Ejemplo: cuál llave de atajo se rechazó y por qué,
 * cuando al teléfono se le contesta lo mismo en todos los casos.
 */
export const NOTA_REGISTRO = 'notaRegistro';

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
      // Lo que diga la ruta va primero: ella ya validó a quién pertenece la
      // petición. Si no, solo cuenta un token que Supabase confirmó; uno
      // inventado no le deja nada a nombre de otra persona.
      const propia = res.locals[QUIEN_REGISTRO] as { id: string; email: string | null } | undefined;
      const identidad = propia ?? identidadVerificada(req.headers.authorization);
      const partes = [res.locals[MOTIVO_ERROR], res.locals[NOTA_REGISTRO]]
        .filter((texto): texto is string => typeof texto === 'string' && texto.length > 0);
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
        detalle: partes.length > 0 ? partes.join('\n').slice(0, 1000) : null,
        version_app: versionDePeticion(req, version),
        dispositivo: clienteDePeticion(req),
      });
    });
    return next();
  };

const textoDeFallo = (error: unknown): string => {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (error && typeof error === 'object' && 'message' in error) {
    const { message, code } = error as { message?: unknown; code?: unknown };
    return typeof code === 'string' ? `${code}: ${String(message)}` : String(message);
  }
  return String(error);
};

const sumarNota = (res: express.Response, texto: string) => {
  const previa = res.locals[NOTA_REGISTRO];
  res.locals[NOTA_REGISTRO] = typeof previa === 'string' && previa.length > 0 ? `${previa}\n${texto}` : texto;
};

/**
 * Contesta un fallo inesperado con un mensaje para personas. El texto de
 * Postgres, Supabase o un proveedor nombra tablas, columnas y restricciones, y
 * las dos apps lo mostraban tal cual en pantalla. Ese detalle sigue llegando a
 * la Auditoría, como nota, y al log del servidor.
 */
export const responderFalloInterno = (
  res: express.Response,
  error: unknown,
  mensaje: string,
  estado = 500,
) => {
  sumarNota(res, textoDeFallo(error));
  return res.status(estado).json({ error: mensaje });
};

/** El estado que trae un error de Express (cuerpo mal formado, por ejemplo), si es de la petición. */
const estadoDeLaPeticion = (error: unknown): number | null => {
  const estado = error && typeof error === 'object'
    ? (error as { status?: unknown; statusCode?: unknown }).status ?? (error as { statusCode?: unknown }).statusCode
    : undefined;
  return typeof estado === 'number' && estado >= 400 && estado < 500 ? estado : null;
};

/**
 * Va al final, después de las rutas. Sin esto, una excepción que se escapa
 * llega al manejador de Express, que contesta HTML con la pila completa cuando
 * NODE_ENV no es «production». Aquí la app recibe JSON con un mensaje claro y
 * la Auditoría el motivo real.
 */
export const capturarExcepcionRuta = (
  error: unknown,
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) => {
  if (res.headersSent) return next(error);
  const estado = estadoDeLaPeticion(error);
  if (estado === null) console.error('[api] Excepción sin manejar:', error);
  return responderFalloInterno(
    res,
    error,
    estado === null ? 'Algo falló de nuestro lado. Intenta de nuevo en un momento.' : 'La solicitud no es válida.',
    estado ?? 500,
  );
};

/** Solo para pruebas. */
export const colaServidorParaPruebas = () => cola;
export const reiniciarColaServidor = () => {
  cola = [];
  correos.clear();
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
};
