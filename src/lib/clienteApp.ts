/**
 * Desde qué tipo de app se usa LukApp: la de Play Store, la PWA instalada, una
 * pestaña del navegador o el navegador de otra app (Instagram, Facebook…).
 *
 * Se guarda en la columna `dispositivo` del registro de eventos (máx. 40) y lo
 * usan tanto la web como el servidor:
 *
 *   * El servidor solo ve el User-Agent. Con eso distingue la app de Play, que
 *     se presenta como `LukAppAndroid/…` (y antes de v12.6.0 como `okhttp/…`),
 *     y la forma del equipo, pero no si la web corre instalada como PWA.
 *   * La web sí lo sabe y se lo manda al servidor en `X-LukApp-Cliente` cuando
 *     anota que se abrió la app, junto con su versión en `X-LukApp-Version`
 *     (una PWA en caché puede ir varias versiones atrás del servidor).
 */
import { VERSION } from '../version';

export type Forma = 'movil' | 'tablet' | 'escritorio';

export type ClienteApp =
  | 'android-play'
  | 'app-expo'
  | 'webview'
  | `pwa-${Forma}`
  | `web-${Forma}`
  /** Solo por User-Agent: no se sabe si es PWA o pestaña. */
  | Forma;

export const CABECERA_CLIENTE = 'X-LukApp-Cliente';
export const CABECERA_VERSION = 'X-LukApp-Version';

const FORMAS: readonly Forma[] = ['movil', 'tablet', 'escritorio'];

const CLIENTES: ReadonlySet<string> = new Set<string>([
  'android-play',
  'app-expo',
  'webview',
  ...FORMAS,
  ...FORMAS.map((f) => `pwa-${f}`),
  ...FORMAS.map((f) => `web-${f}`),
]);

/** Lo que llega en la cabecera se acepta solo si es uno de los valores conocidos. */
export const esClienteApp = (valor: unknown): valor is ClienteApp =>
  typeof valor === 'string' && CLIENTES.has(valor);

const formaDeUserAgent = (ua: string): Forma => {
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|Android|iPhone/i.test(ua)) return 'movil';
  return 'escritorio';
};

/** Lo que se puede saber solo con el User-Agent. null si no parece una app ni un navegador. */
export const clienteDeUserAgent = (ua: string | null | undefined): ClienteApp | null => {
  if (!ua) return null;
  // La app nativa de Play. Hasta v12.5.0 no se presentaba y salía el
  // User-Agent de OkHttp, que ningún navegador usa.
  if (/LukAppAndroid|^okhttp\//i.test(ua)) return 'android-play';
  // La app vieja de Expo: una WebView con su propia marca.
  if (/LukAppNativeAudio/i.test(ua)) return 'app-expo';
  // Una WebView de Android sin esas marcas es el navegador de otra app.
  if (/; wv\)/i.test(ua)) return 'webview';
  if (/Mozilla\/|AppleWebKit|Gecko\//i.test(ua)) return formaDeUserAgent(ua);
  return null;
};

/** V0.0.0, con un sufijo opcional como el «-debug» de las compilaciones de prueba de Android. */
const PATRON_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z]{1,10})?$/;

export const esVersionApp = (valor: unknown): valor is string =>
  typeof valor === 'string' && PATRON_VERSION.test(valor);

/** La versión de la app de Play, que va en su User-Agent desde v12.6.0. */
export const versionDeUserAgent = (ua: string | null | undefined): string | null => {
  const version = /LukAppAndroid\/(\S+)/i.exec(ua ?? '')?.[1];
  return esVersionApp(version) ? version : null;
};

/** Cómo se agrupa en Auditoría: lo que le sirve saber a quien administra. */
export type GrupoApp = 'play' | 'pwa' | 'navegador' | 'otra-app';

export const GRUPOS_APP: readonly GrupoApp[] = ['play', 'pwa', 'navegador', 'otra-app'];

export const esGrupoApp = (valor: unknown): valor is GrupoApp =>
  typeof valor === 'string' && (GRUPOS_APP as readonly string[]).includes(valor);

/**
 * null si no se sabe: eventos anteriores a v12.6.0, avisos automáticos (pagos,
 * correos) y llamadas de la web que solo dicen la forma del equipo.
 */
export const grupoDeCliente = (dispositivo: string | null | undefined): GrupoApp | null => {
  if (!dispositivo) return null;
  // La app de Expo también era la que se descargaba de Play.
  if (dispositivo === 'android-play' || dispositivo === 'app-expo') return 'play';
  if (dispositivo.startsWith('pwa-')) return 'pwa';
  if (dispositivo.startsWith('web-')) return 'navegador';
  if (dispositivo === 'webview') return 'otra-app';
  return null;
};

/** Lo que se mira del navegador. Sin `window` porque este archivo también lo compila el servidor. */
const entorno = globalThis as typeof globalThis & {
  __LUKAPP_NATIVE__?: boolean;
  matchMedia?: (consulta: string) => { matches: boolean };
};

const esPwaInstalada = (): boolean => {
  const ver = (modo: string) => entorno.matchMedia?.(`(display-mode: ${modo})`).matches === true;
  return ver('standalone') || ver('fullscreen') || (navigator as Navigator & { standalone?: boolean }).standalone === true;
};

/** En el navegador: el User-Agent más si la web corre instalada como PWA. */
export const clienteDelNavegador = (): ClienteApp | null => {
  if (typeof navigator === 'undefined') return null;
  if (entorno.__LUKAPP_NATIVE__ === true) return 'app-expo';
  const base = clienteDeUserAgent(navigator.userAgent);
  if (base === null || !FORMAS.includes(base as Forma)) return base;
  return `${esPwaInstalada() ? 'pwa' : 'web'}-${base as Forma}`;
};

/** Las cabeceras listas para un `fetch` a la API: qué app es y su versión. */
export const cabecerasCliente = (): Record<string, string> => {
  const cliente = clienteDelNavegador();
  return cliente ? { [CABECERA_CLIENTE]: cliente, [CABECERA_VERSION]: VERSION } : { [CABECERA_VERSION]: VERSION };
};
