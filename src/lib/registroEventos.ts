/**
 * Registro de eventos del navegador: lo que hace la persona y lo que falla.
 *
 * Todo pasa por aquí y se manda a `registro_eventos` en lotes, no una petición
 * por evento:
 *
 *   * Eventos iguales (misma acción y ruta) que llegan seguidos se funden en una
 *     sola fila con `veces`, así una sincronización que guarda cada pocos
 *     segundos no llena la tabla.
 *   * Se envía cada 30 s, al juntar 25 filas o cuando la pestaña se esconde.
 *   * Hay un tope por carga de página: si algo entra en bucle, deja de anotar
 *     en vez de ahogar la base de datos.
 *
 * Nunca se guarda el contenido de lo que se hizo (montos, descripciones): solo
 * el verbo, la tabla o ruta y el código de respuesta.
 *
 * Registrar jamás puede romper la app: cualquier fallo aquí se traga en
 * silencio.
 */
import { VERSION } from '../version';

export type TipoEvento = 'actividad' | 'error';

export interface EventoApp {
  tipo: TipoEvento;
  accion: string;
  ruta?: string;
  estado?: number;
  duracion_ms?: number;
  detalle?: string;
}

interface Fila extends EventoApp {
  veces: number;
  clave: string;
}

export interface ConfiguracionRegistro {
  url: string;
  clave: string;
  /** El token de la sesión actual, o null si no hay nadie dentro. */
  obtenerToken: () => Promise<string | null>;
  /** El fetch sin envolver, para que los envíos del registro no se registren. */
  fetchCrudo: typeof fetch;
}

const INTERVALO_MS = 30_000;
const MAX_LOTE = 25;
const MAX_POR_CARGA = 300;

let configuracion: ConfiguracionRegistro | null = null;
let cola: Fila[] = [];
let anotados = 0;
let temporizador: ReturnType<typeof setTimeout> | null = null;

const recortar = (texto: string | undefined, maximo: number): string | undefined =>
  texto === undefined ? undefined : texto.length > maximo ? `${texto.slice(0, maximo - 1)}…` : texto;

const tipoDispositivo = (): string | undefined => {
  if (typeof navigator === 'undefined') return undefined;
  const ua = navigator.userAgent;
  if (/LukAppAndroid|; wv\)/i.test(ua)) return 'android-app';
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|Android|iPhone/i.test(ua)) return 'movil';
  return 'escritorio';
};

/** El `sub` de un JWT, sin verificarlo: la política de RLS es la que manda. */
export const usuarioDeToken = (token: string): string | null => {
  try {
    const carga = token.split('.')[1];
    if (!carga) return null;
    const json = JSON.parse(atob(carga.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown; role?: unknown };
    return json.role === 'authenticated' && typeof json.sub === 'string' ? json.sub : null;
  } catch {
    return null;
  }
};

export const configurarRegistroEventos = (cfg: ConfiguracionRegistro): void => {
  configuracion = cfg;
};

const programar = () => {
  if (temporizador || typeof window === 'undefined') return;
  temporizador = setTimeout(() => {
    temporizador = null;
    void enviarRegistro();
  }, INTERVALO_MS);
};

export const registrarEvento = (evento: EventoApp): void => {
  try {
    const accion = recortar(evento.accion.trim(), 160);
    if (!accion) return;
    const ruta = recortar(evento.ruta, 300);
    const clave = `${evento.tipo}|${accion}|${ruta ?? ''}|${evento.estado ?? ''}`;
    const ultima = cola[cola.length - 1];
    if (ultima && ultima.clave === clave) {
      ultima.veces += 1;
      return;
    }
    if (anotados >= MAX_POR_CARGA) return;
    anotados += 1;
    cola.push({ ...evento, accion, ruta, detalle: recortar(evento.detalle, 1000), veces: 1, clave });
    if (cola.length >= MAX_LOTE) void enviarRegistro();
    else programar();
  } catch {
    // Registrar nunca rompe la app.
  }
};

export const reportarError = (error: unknown, contexto: string): void => {
  const mensaje = error instanceof Error
    ? `${error.name}: ${error.message}${error.stack ? `\n${error.stack.split('\n').slice(1, 4).join('\n')}` : ''}`
    : typeof error === 'string' ? error : 'Error desconocido';
  registrarEvento({
    tipo: 'error',
    accion: contexto,
    ruta: typeof location !== 'undefined' ? location.pathname : undefined,
    detalle: mensaje,
  });
};

/** Manda lo que haya en la cola. Exportado para las pruebas y para salir de la página. */
export const enviarRegistro = async (alSalir = false, tokenDeRespaldo?: string): Promise<void> => {
  if (!configuracion || cola.length === 0) return;
  const lote = cola;
  cola = [];
  try {
    const token = tokenDeRespaldo ?? await configuracion.obtenerToken();
    const usuarioId = token ? usuarioDeToken(token) : null;
    // Sin sesión, la política solo acepta errores anónimos: la actividad suelta
    // de alguien que ya salió se descarta en vez de tumbar todo el lote.
    const filas = lote
      .filter((f) => usuarioId || f.tipo === 'error')
      .map((f) => ({
        tipo: f.tipo,
        origen: 'app',
        usuario_id: usuarioId,
        accion: f.accion,
        ruta: f.ruta ?? null,
        estado: f.estado ?? null,
        duracion_ms: f.duracion_ms ?? null,
        veces: Math.min(f.veces, 10_000),
        detalle: f.detalle ?? null,
        version_app: VERSION,
        dispositivo: tipoDispositivo() ?? null,
      }));
    if (filas.length === 0) return;
    await configuracion.fetchCrudo(`${configuracion.url}/rest/v1/registro_eventos`, {
      method: 'POST',
      keepalive: alSalir,
      headers: {
        apikey: configuracion.clave,
        Authorization: `Bearer ${token && usuarioId ? token : configuracion.clave}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(filas),
    });
  } catch {
    // Si no se pudo enviar, se pierde: es un registro, no datos de la persona.
  }
};

// ---------------------------------------------------------------------------
// Peticiones a Supabase: qué cuenta como acción y qué como fallo.

const VERBOS: Record<string, string> = {
  POST: 'Guardó',
  PUT: 'Guardó',
  PATCH: 'Editó',
  DELETE: 'Eliminó',
};

export interface DescripcionPeticion {
  tipo: 'datos' | 'rpc' | 'auth' | 'storage' | 'otro';
  nombre: string;
  ruta: string;
}

export const describirPeticion = (url: string, base: string): DescripcionPeticion | null => {
  if (!url.startsWith(base)) return null;
  const ruta = url.slice(base.length).split('?')[0] ?? '';
  if (ruta.startsWith('/rest/v1/registro_eventos')) return null;
  const rpc = /^\/rest\/v1\/rpc\/([\w-]+)/.exec(ruta);
  if (rpc) return { tipo: 'rpc', nombre: rpc[1]!, ruta };
  const tabla = /^\/rest\/v1\/([\w-]+)/.exec(ruta);
  if (tabla) return { tipo: 'datos', nombre: tabla[1]!, ruta };
  const auth = /^\/auth\/v1\/([\w-]+)/.exec(ruta);
  if (auth) return { tipo: 'auth', nombre: auth[1]!, ruta };
  const storage = /^\/storage\/v1\/object\/([\w-]+)/.exec(ruta);
  if (storage) return { tipo: 'storage', nombre: storage[1]!, ruta };
  return { tipo: 'otro', nombre: ruta, ruta };
};

/** Las acciones de cuenta que vale la pena anotar; los refrescos de token no. */
export const accionDeAuth = (metodo: string, nombre: string, url: string): string | null => {
  if (metodo === 'POST' && nombre === 'signup') return 'Creó su cuenta';
  if (metodo === 'POST' && nombre === 'logout') return 'Cerró sesión';
  if (metodo === 'POST' && nombre === 'recover') return 'Pidió recuperar la contraseña';
  if (metodo === 'PUT' && nombre === 'user') return 'Actualizó sus datos de acceso';
  if (metodo === 'POST' && nombre === 'token') {
    const tipo = /[?&]grant_type=([\w_]+)/.exec(url)?.[1];
    if (tipo && tipo !== 'refresh_token') return 'Inició sesión';
  }
  return null;
};

const tokenDeCabeceras = (cabeceras: HeadersInit | undefined): string | null => {
  if (!cabeceras) return null;
  const valor = new Headers(cabeceras).get('Authorization');
  const token = valor?.replace(/^Bearer\s+/i, '') ?? null;
  return token && usuarioDeToken(token) ? token : null;
};

const textoDeFallo = async (respuesta: Response): Promise<string | undefined> => {
  try {
    const cuerpo = await respuesta.clone().text();
    try {
      const json = JSON.parse(cuerpo) as { message?: unknown; msg?: unknown; error_description?: unknown; code?: unknown; error_code?: unknown };
      const mensaje = [json.message, json.msg, json.error_description].find((m) => typeof m === 'string') as string | undefined;
      const codigo = [json.code, json.error_code].find((c) => typeof c === 'string' || typeof c === 'number');
      // `details` se omite a propósito: Postgres pone ahí los valores de la fila.
      return [codigo, mensaje].filter(Boolean).join(' · ') || undefined;
    } catch {
      return cuerpo.slice(0, 200) || undefined;
    }
  } catch {
    return undefined;
  }
};

/**
 * Envuelve el fetch del cliente de Supabase: anota las escrituras como
 * actividad y cualquier respuesta fallida como error. Las lecturas que salen
 * bien no se anotan: son la mayoría del tráfico y no dicen nada.
 */
export const observarFetch = (base: string, fetchInterno: typeof fetch): typeof fetch =>
  async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
    const inicio = Date.now();
    let descripcion: DescripcionPeticion | null = null;
    try {
      descripcion = describirPeticion(url, base);
    } catch {
      descripcion = null;
    }
    try {
      const respuesta = await fetchInterno(entrada, init);
      if (descripcion) {
        const duracion = Date.now() - inicio;
        if (respuesta.status >= 400) {
          const d = descripcion;
          void textoDeFallo(respuesta).then((detalle) => registrarEvento({
            tipo: 'error',
            accion: d.tipo === 'auth'
              ? d.nombre === 'token' && !url.includes('refresh_token')
                ? 'Inicio de sesión rechazado'
                : `Autenticación rechazada (${d.nombre})`
              : `Falló ${metodo} ${d.nombre}`,
            ruta: d.ruta,
            estado: respuesta.status,
            duracion_ms: duracion,
            detalle,
          }));
        } else if (descripcion.tipo === 'auth') {
          const accion = accionDeAuth(metodo, descripcion.nombre, url);
          if (accion) {
            registrarEvento({ tipo: 'actividad', accion, ruta: descripcion.ruta, estado: respuesta.status });
            // Después de salir ya no hay sesión con la que firmar el envío:
            // se manda ya, con el token que llevaba la petición de salida.
            if (descripcion.nombre === 'logout') {
              const token = tokenDeCabeceras(init?.headers ?? (entrada instanceof Request ? entrada.headers : undefined));
              if (token) void enviarRegistro(false, token);
            }
          }
        } else if ((descripcion.tipo === 'datos' || descripcion.tipo === 'storage') && VERBOS[metodo]) {
          registrarEvento({
            tipo: 'actividad',
            accion: `${VERBOS[metodo]} · ${descripcion.nombre}`,
            ruta: descripcion.ruta,
            estado: respuesta.status,
            duracion_ms: duracion,
          });
        } else if (descripcion.tipo === 'rpc') {
          registrarEvento({
            tipo: 'actividad',
            accion: `Ejecutó · ${descripcion.nombre}`,
            ruta: descripcion.ruta,
            estado: respuesta.status,
            duracion_ms: duracion,
          });
        }
      }
      return respuesta;
    } catch (error) {
      // Sin conexión no es un fallo de LukApp: el modo sin internet ya lo cubre.
      const enLinea = typeof navigator === 'undefined' || navigator.onLine !== false;
      const abortado = error instanceof DOMException && error.name === 'AbortError';
      if (descripcion && enLinea && !abortado) {
        registrarEvento({
          tipo: 'error',
          accion: `Sin respuesta de ${metodo} ${descripcion.nombre}`,
          ruta: descripcion.ruta,
          duracion_ms: Date.now() - inicio,
          detalle: error instanceof Error ? error.message : undefined,
        });
      }
      throw error;
    }
  };

// ---------------------------------------------------------------------------
// Errores globales del navegador y salida de la página.

let capturaInstalada = false;

export const instalarCapturaErroresGlobales = (): void => {
  if (capturaInstalada || typeof window === 'undefined') return;
  capturaInstalada = true;
  window.addEventListener('error', (evento) => {
    // Los errores de recursos (una imagen que no cargó) no traen `error`.
    if (!evento.error && !evento.message) return;
    // «Script error.» es un error de otro origen sin detalle: no se puede hacer nada con él.
    if (evento.message === 'Script error.') return;
    reportarError(evento.error ?? evento.message, 'Error de JavaScript');
  });
  window.addEventListener('unhandledrejection', (evento) => {
    reportarError(evento.reason, 'Promesa rechazada sin manejar');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void enviarRegistro(true);
  });
};

/** Solo para pruebas. */
export const reiniciarRegistroParaPruebas = (): void => {
  configuracion = null;
  cola = [];
  anotados = 0;
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
};

export const colaParaPruebas = (): readonly Fila[] => cola;
