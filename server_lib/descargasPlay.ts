/**
 * Descargas de LukApp en Google Play, leídas de los reportes que Google deja
 * en el bucket de Cloud Storage de la cuenta de desarrollador.
 *
 * La API de Google Play no da instalaciones: solo existen como CSV mensuales
 * en `gs://pubsite_prod_rev_…/stats/installs/`. Google los publica con 3 a 7
 * días de retraso y avisa que las columnas pueden cambiar, así que aquí se
 * buscan por nombre y nunca por posición.
 *
 * Usa la misma cuenta de servicio que los cobros, con otro alcance (solo
 * lectura de Storage). En Play Console esa cuenta necesita el permiso global
 * «Ver información de la app y descargar informes masivos».
 */
import {
  ALCANCE_LECTURA_STORAGE,
  type CuentaServicioGoogle,
  ErrorGooglePlay,
  LIMITE_GOOGLE_MS,
  configuracionGooglePlay,
  obtenerTokenAccesoGoogle,
  olvidarTokenGoogle,
} from './googlePlay.ts';

type Fetch = typeof fetch;

const API_STORAGE = 'https://storage.googleapis.com/storage/v1/b';

export interface ConfiguracionReportesPlay {
  cuenta: CuentaServicioGoogle;
  paquete: string;
  bucket: string;
}

export type EstadoConfiguracionPlay =
  | { listo: true; config: ConfiguracionReportesPlay }
  | { listo: false; falta: string };

/**
 * Acepta el URI tal como lo copia el botón de Play Console
 * (`gs://pubsite_prod_rev_0123/`) o solo el nombre del bucket.
 */
export const normalizarBucket = (crudo: string | undefined): string | null => {
  const limpio = crudo?.trim().replace(/^gs:\/\//i, '').split('/')[0]?.trim() ?? '';
  return /^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(limpio) ? limpio : null;
};

export const configuracionReportesPlay = (entorno: NodeJS.ProcessEnv = process.env): EstadoConfiguracionPlay => {
  const bucket = normalizarBucket(entorno.GOOGLE_PLAY_BUCKET_REPORTES);
  if (!bucket) return { listo: false, falta: 'GOOGLE_PLAY_BUCKET_REPORTES' };
  try {
    const { cuenta, paquete } = configuracionGooglePlay(entorno);
    return { listo: true, config: { cuenta, paquete, bucket } };
  } catch {
    return { listo: false, falta: 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON' };
  }
};

/**
 * Google escribe estos CSV en UTF-16 con marca de orden de bytes. Se acepta
 * también UTF-8 por si algún día cambian, como ya cambiaron las columnas.
 */
export const decodificarCsvPlay = (bytes: Uint8Array): string => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const invertidos = new Uint8Array(bytes.length - 2);
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      invertidos[i - 2] = bytes[i + 1];
      invertidos[i - 1] = bytes[i];
    }
    return new TextDecoder('utf-16le').decode(invertidos);
  }
  // Sin marca: si el segundo byte es nulo, es UTF-16LE de texto ASCII.
  if (bytes.length > 1 && bytes[1] === 0 && bytes[0] !== 0) return new TextDecoder('utf-16le').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');
};

/** CSV con comillas dobles y comas dentro de comillas. Devuelve filas por nombre de columna en minúsculas. */
export const leerCsv = (texto: string): Array<Record<string, string>> => {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let entreComillas = false;
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i += 1; }
      else if (c === '"') entreComillas = false;
      else campo += c;
    } else if (c === '"') entreComillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i += 1;
      fila.push(campo); campo = '';
      if (fila.some((v) => v.trim() !== '')) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((v) => v.trim() !== '')) filas.push(fila);

  const [cabecera, ...cuerpo] = filas;
  if (!cabecera) return [];
  const nombres = cabecera.map((n) => n.trim().toLowerCase().replace(/\s+/g, ' '));
  return cuerpo.map((valores) => Object.fromEntries(nombres.map((n, i) => [n, (valores[i] ?? '').trim()])));
};

// Google renombró columnas más de una vez; se prueba en orden hasta encontrar una.
const COLUMNAS = {
  fecha: ['date'],
  totalUsuarios: ['total user installs'],
  instalaciones: ['daily user installs', 'daily device installs', 'install events'],
  desinstalaciones: ['daily user uninstalls', 'daily device uninstalls', 'uninstall events'],
  activos: ['active device installs', 'installs on active devices', 'current device installs'],
} as const;

const columna = (filas: Array<Record<string, string>>, opciones: readonly string[]): string | null =>
  opciones.find((nombre) => filas.some((f) => nombre in f)) ?? null;

const numero = (valor: string | undefined): number => {
  const n = Number((valor ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export interface DiaPlay {
  fecha: string;
  instalaciones: number;
  desinstalaciones: number;
}

export interface ResumenDescargasPlay {
  /** Personas distintas que alguna vez instalaron la app. Null si el reporte ya no trae esa columna. */
  totalUsuarios: number | null;
  /** Dispositivos que la tienen instalada y se usaron hace poco. */
  dispositivosActivos: number | null;
  ultimaFecha: string | null;
  porDia: DiaPlay[];
}

/**
 * Resume las filas de uno o varios meses. Si el reporte trae una fila por país
 * (o por otra dimensión), las suma por día.
 */
export const resumirInstalacionesPlay = (filas: Array<Record<string, string>>): ResumenDescargasPlay => {
  const fecha = columna(filas, COLUMNAS.fecha);
  if (!fecha) return { totalUsuarios: null, dispositivosActivos: null, ultimaFecha: null, porDia: [] };
  const total = columna(filas, COLUMNAS.totalUsuarios);
  const instalaciones = columna(filas, COLUMNAS.instalaciones);
  const desinstalaciones = columna(filas, COLUMNAS.desinstalaciones);
  const activos = columna(filas, COLUMNAS.activos);

  const porFecha = new Map<string, { instalaciones: number; desinstalaciones: number; total: number; activos: number }>();
  for (const fila of filas) {
    const dia = fila[fecha];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia ?? '')) continue;
    const acumulado = porFecha.get(dia) ?? { instalaciones: 0, desinstalaciones: 0, total: 0, activos: 0 };
    if (instalaciones) acumulado.instalaciones += numero(fila[instalaciones]);
    if (desinstalaciones) acumulado.desinstalaciones += numero(fila[desinstalaciones]);
    if (total) acumulado.total += numero(fila[total]);
    if (activos) acumulado.activos += numero(fila[activos]);
    porFecha.set(dia, acumulado);
  }

  const dias = [...porFecha.keys()].sort();
  const ultima = dias.at(-1) ?? null;
  return {
    totalUsuarios: total && ultima ? porFecha.get(ultima)!.total : null,
    dispositivosActivos: activos && ultima ? porFecha.get(ultima)!.activos : null,
    ultimaFecha: ultima,
    porDia: dias.map((dia) => ({
      fecha: dia,
      instalaciones: porFecha.get(dia)!.instalaciones,
      desinstalaciones: porFecha.get(dia)!.desinstalaciones,
    })),
  };
};

const pedirStorage = async (
  config: ConfiguracionReportesPlay,
  url: string,
  fetchFn: Fetch,
): Promise<Response> => {
  const token = await obtenerTokenAccesoGoogle(config, fetchFn, Date.now(), ALCANCE_LECTURA_STORAGE);
  const respuesta = await fetchFn(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(LIMITE_GOOGLE_MS) });
  if (respuesta.status === 401) olvidarTokenGoogle(config.cuenta, ALCANCE_LECTURA_STORAGE);
  if (respuesta.status === 403) {
    throw new ErrorGooglePlay('La cuenta de servicio no puede leer los reportes. En Play Console dale el permiso global «Ver información de la app y descargar informes masivos».', 403);
  }
  if (respuesta.status === 404) {
    throw new ErrorGooglePlay('Ese bucket no existe. Copia de nuevo el URI de Cloud Storage desde Play Console.', 404);
  }
  if (!respuesta.ok) throw new ErrorGooglePlay(`Cloud Storage respondió ${respuesta.status}.`, respuesta.status);
  return respuesta;
};

/** De los archivos del bucket, los dos meses más recientes de este paquete, prefiriendo el resumen general. */
export const elegirArchivosInstalaciones = (nombres: readonly string[], paquete: string, meses = 2): string[] => {
  const prefijo = `stats/installs/installs_${paquete.toLowerCase()}_`;
  const porMes = new Map<string, Map<string, string>>();
  for (const nombre of nombres) {
    if (!nombre.toLowerCase().startsWith(prefijo)) continue;
    const coincide = /_(\d{6})_([a-z_]+)\.csv$/i.exec(nombre);
    if (!coincide) continue;
    const [, mes, dimension] = coincide;
    porMes.set(mes, (porMes.get(mes) ?? new Map()).set(dimension.toLowerCase(), nombre));
  }
  return [...porMes.keys()]
    .sort()
    .slice(-meses)
    .map((mes) => {
      const archivos = porMes.get(mes)!;
      // El general trae una fila por día; si no está, el de países se suma por día.
      return archivos.get('overview') ?? archivos.get('country') ?? null;
    })
    .filter((n): n is string => n !== null);
};

export const leerDescargasPlay = async (
  config: ConfiguracionReportesPlay,
  fetchFn: Fetch = fetch,
): Promise<ResumenDescargasPlay & { archivos: string[] }> => {
  const nombres: string[] = [];
  let pagina: string | undefined;
  // El bucket guarda años de reportes de todo tipo; se limita a lo de instalaciones.
  for (let vuelta = 0; vuelta < 10; vuelta += 1) {
    const parametros = new URLSearchParams({ prefix: 'stats/installs/', fields: 'items(name),nextPageToken', maxResults: '1000' });
    if (pagina) parametros.set('pageToken', pagina);
    const respuesta = await pedirStorage(config, `${API_STORAGE}/${encodeURIComponent(config.bucket)}/o?${parametros}`, fetchFn);
    const datos = await respuesta.json() as { items?: Array<{ name?: unknown }>; nextPageToken?: unknown };
    for (const item of datos.items ?? []) if (typeof item.name === 'string') nombres.push(item.name);
    pagina = typeof datos.nextPageToken === 'string' ? datos.nextPageToken : undefined;
    if (!pagina) break;
  }

  const archivos = elegirArchivosInstalaciones(nombres, config.paquete);
  const filas: Array<Record<string, string>> = [];
  for (const archivo of archivos) {
    const respuesta = await pedirStorage(
      config,
      `${API_STORAGE}/${encodeURIComponent(config.bucket)}/o/${encodeURIComponent(archivo)}?alt=media`,
      fetchFn,
    );
    filas.push(...leerCsv(decodificarCsvPlay(new Uint8Array(await respuesta.arrayBuffer()))));
  }
  return { ...resumirInstalacionesPlay(filas), archivos };
};
