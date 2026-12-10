/**
 * Google Play Billing del lado del servidor: credenciales de la cuenta de
 * servicio, lectura y reconocimiento de suscripciones, y la interpretación de
 * lo que Google responde. Sin SDK de Google: el JWT se firma con node:crypto
 * para no sumar una dependencia enorme por dos llamadas HTTP.
 */
import { createHash, sign, timingSafeEqual } from 'node:crypto';

export const PRODUCTO_PREMIUM_GOOGLE = 'lukapp_premium';
export const PASARELA_GOOGLE_PLAY = 'google_play';
const PAQUETE_POR_DEFECTO = 'lukApp.App';
const ALCANCE_ANDROID_PUBLISHER = 'https://www.googleapis.com/auth/androidpublisher';
/** Los reportes de descargas viven en Cloud Storage, no en la API de Play. */
export const ALCANCE_LECTURA_STORAGE = 'https://www.googleapis.com/auth/devstorage.read_only';
// Fija, no la del JSON: si la credencial trajera otra `token_uri`, el JWT
// firmado terminaría en un servidor ajeno.
const URL_TOKEN_GOOGLE = 'https://oauth2.googleapis.com/token';
const API_PUBLISHER = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
/**
 * Google suele contestar en menos de un segundo. Sin límite, una llamada
 * colgada dejaba la confirmación de una compra esperando sin respuesta.
 */
export const LIMITE_GOOGLE_MS = 15_000;

export type Ciclo = 'mensual' | 'anual';
export type EstadoCompraGoogle = 'activa' | 'pendiente' | 'vencida' | 'revocada' | 'en_espera';
type Fetch = typeof fetch;

export interface CuentaServicioGoogle {
  client_email: string;
  private_key: string;
}

export interface ConfiguracionGooglePlay {
  cuenta: CuentaServicioGoogle;
  paquete: string;
}

/** Un error de Google con su código HTTP, para distinguir "token inválido" de "Google caído". */
export class ErrorGooglePlay extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ErrorGooglePlay';
  }
}

// La variable llega en base64 porque los paneles de variables de entorno
// rompen los saltos de línea de la clave privada. Se acepta también el JSON
// plano para no castigar a quien lo pegue tal cual en local.
export const configuracionGooglePlay = (entorno: NodeJS.ProcessEnv = process.env): ConfiguracionGooglePlay => {
  const crudo = entorno.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim();
  if (!crudo) throw new Error('Falta GOOGLE_PLAY_SERVICE_ACCOUNT_JSON.');
  let datos: unknown;
  try {
    const texto = crudo.startsWith('{') ? crudo : Buffer.from(crudo, 'base64').toString('utf8');
    datos = JSON.parse(texto);
  } catch {
    throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON no es un JSON válido en base64.');
  }
  const cuenta = datos as Partial<CuentaServicioGoogle> | null;
  if (!cuenta || typeof cuenta.client_email !== 'string' || !cuenta.client_email.includes('@')
    || typeof cuenta.private_key !== 'string' || !cuenta.private_key.includes('PRIVATE KEY')) {
    throw new Error('La cuenta de servicio de Google Play no trae client_email y private_key.');
  }
  const paquete = entorno.GOOGLE_PLAY_PACKAGE?.trim() || PAQUETE_POR_DEFECTO;
  return { cuenta: { client_email: cuenta.client_email, private_key: cuenta.private_key }, paquete };
};

const base64Url = (valor: Buffer | string): string => Buffer.from(valor).toString('base64url');

export const firmarJwtCuentaServicio = (
  cuenta: CuentaServicioGoogle,
  ahoraSegundos: number,
  alcance: string = ALCANCE_ANDROID_PUBLISHER,
): string => {
  const cabecera = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const reclamos = base64Url(JSON.stringify({
    iss: cuenta.client_email,
    scope: alcance,
    aud: URL_TOKEN_GOOGLE,
    iat: ahoraSegundos,
    exp: ahoraSegundos + 3600,
  }));
  const contenido = `${cabecera}.${reclamos}`;
  const firma = sign('RSA-SHA256', Buffer.from(contenido), cuenta.private_key);
  return `${contenido}.${base64Url(firma)}`;
};

// Un token de acceso dura una hora; pedir uno por compra gastaría cuota y
// sumaría latencia a cada verificación.
const cacheTokens = new Map<string, { token: string; venceMs: number }>();
const claveCacheToken = (cuenta: CuentaServicioGoogle, alcance: string) => `${cuenta.client_email} ${alcance}`;
export const reiniciarCacheTokenGoogle = () => cacheTokens.clear();
export const olvidarTokenGoogle = (cuenta: CuentaServicioGoogle, alcance: string) => cacheTokens.delete(claveCacheToken(cuenta, alcance));

export const obtenerTokenAccesoGoogle = async (
  config: Pick<ConfiguracionGooglePlay, 'cuenta'>,
  fetchFn: Fetch = fetch,
  ahoraMs = Date.now(),
  // Un token solo sirve para el alcance con que se pidió: por eso la caché
  // separa el de cobros del de reportes aunque la cuenta sea la misma.
  alcance: string = ALCANCE_ANDROID_PUBLISHER,
): Promise<string> => {
  const clave = claveCacheToken(config.cuenta, alcance);
  const enCache = cacheTokens.get(clave);
  // Un minuto de margen: un token que vence durante la llamada da 401.
  if (enCache && enCache.venceMs - 60_000 > ahoraMs) return enCache.token;

  const assertion = firmarJwtCuentaServicio(config.cuenta, Math.floor(ahoraMs / 1000), alcance);
  const respuesta = await fetchFn(URL_TOKEN_GOOGLE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    signal: AbortSignal.timeout(LIMITE_GOOGLE_MS),
  });
  const datos = await respuesta.json().catch(() => null) as { access_token?: unknown; expires_in?: unknown } | null;
  if (!respuesta.ok || typeof datos?.access_token !== 'string') {
    throw new ErrorGooglePlay('Google rechazó las credenciales de la cuenta de servicio.', 503);
  }
  const segundos = Number(datos.expires_in);
  cacheTokens.set(clave, {
    token: datos.access_token,
    venceMs: ahoraMs + (Number.isFinite(segundos) && segundos > 0 ? segundos : 3600) * 1000,
  });
  return datos.access_token;
};

const llamarPublisher = async (
  config: ConfiguracionGooglePlay,
  ruta: string,
  metodo: 'GET' | 'POST',
  fetchFn: Fetch,
): Promise<unknown> => {
  const token = await obtenerTokenAccesoGoogle(config, fetchFn);
  const respuesta = await fetchFn(`${API_PUBLISHER}/${encodeURIComponent(config.paquete)}/${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
    ...(metodo === 'POST' ? { body: '{}' } : {}),
    signal: AbortSignal.timeout(LIMITE_GOOGLE_MS),
  });
  if (respuesta.status === 401) olvidarTokenGoogle(config.cuenta, ALCANCE_ANDROID_PUBLISHER);
  if (!respuesta.ok) {
    throw new ErrorGooglePlay(`Google Play respondió ${respuesta.status} en ${ruta.split('/')[0]}.`, respuesta.status);
  }
  const texto = await respuesta.text();
  return texto ? JSON.parse(texto) : {};
};

export const leerSuscripcionGoogle = (
  config: ConfiguracionGooglePlay,
  purchaseToken: string,
  fetchFn: Fetch = fetch,
) => llamarPublisher(config, `purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`, 'GET', fetchFn);

// subscriptionsv2 no tiene acknowledge; sigue viviendo en la API v1, que pide
// el productId. Sin reconocer en tres días, Google reembolsa la compra.
export const reconocerSuscripcionGoogle = async (
  config: ConfiguracionGooglePlay,
  productId: string,
  purchaseToken: string,
  fetchFn: Fetch = fetch,
): Promise<void> => {
  await llamarPublisher(
    config,
    `purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
    'POST',
    fetchFn,
  );
};

export interface SuscripcionGoogleInterpretada {
  estado: EstadoCompraGoogle;
  enGracia: boolean;
  ciclo: Ciclo | null;
  productId: string | null;
  orderId: string | null;
  venceEn: string | null;
  valorCop: number | null;
  cuentaOfuscada: string | null;
  reconocida: boolean;
}

const registro = (valor: unknown): Record<string, unknown> =>
  (typeof valor === 'object' && valor !== null ? valor as Record<string, unknown> : {});
const texto = (valor: unknown): string | null => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);

const ESTADOS: Record<string, EstadoCompraGoogle> = {
  SUBSCRIPTION_STATE_ACTIVE: 'activa',
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'activa',
  // Cancelada por la persona pero pagada hasta el vencimiento: el beneficio
  // sigue hasta `expiryTime`, como en la tienda.
  SUBSCRIPTION_STATE_CANCELED: 'activa',
  SUBSCRIPTION_STATE_PENDING: 'pendiente',
  SUBSCRIPTION_STATE_ON_HOLD: 'en_espera',
  SUBSCRIPTION_STATE_PAUSED: 'en_espera',
  SUBSCRIPTION_STATE_EXPIRED: 'vencida',
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'vencida',
};

/**
 * Traduce `purchases.subscriptionsv2` a lo que LukApp necesita. Pura: no
 * consulta nada, así que el precio de respaldo llega como argumento.
 */
export const interpretarSuscripcionGoogle = (
  json: unknown,
  precios?: { mensualCop: number; anualCop: number },
  ahora: Date = new Date(),
): SuscripcionGoogleInterpretada => {
  const datos = registro(json);
  const linea = registro(Array.isArray(datos.lineItems) ? datos.lineItems[0] : undefined);
  const plan = texto(registro(linea.offerDetails).basePlanId);
  const ciclo: Ciclo | null = plan === 'mensual' || plan === 'anual' ? plan : null;
  const estadoGoogle = texto(datos.subscriptionState) ?? '';
  let estado: EstadoCompraGoogle = ESTADOS[estadoGoogle] ?? 'pendiente';
  const enGracia = estadoGoogle === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD';

  const venceMs = Date.parse(texto(linea.expiryTime) ?? '');
  const venceEn = Number.isFinite(venceMs) ? new Date(venceMs).toISOString() : null;
  // Una cancelada (o una activa con reloj atrasado de Google) cuyo periodo ya
  // pasó no da Premium. La gracia sí, aunque su fecha haya quedado atrás:
  // Google sigue intentando cobrar y avisa cuando se resuelve.
  if (estado === 'activa' && !enGracia && (!venceEn || venceMs <= ahora.getTime())) estado = 'vencida';

  const precio = registro(registro(linea.autoRenewingPlan).recurringPrice);
  let valorCop: number | null = null;
  if (precio.currencyCode === 'COP') {
    const valor = Number(precio.units ?? 0) + Number(precio.nanos ?? 0) / 1e9;
    if (Number.isFinite(valor) && valor > 0) valorCop = Math.round(valor);
  }
  if (valorCop === null && precios && ciclo) {
    const respaldo = ciclo === 'anual' ? precios.anualCop : precios.mensualCop;
    if (Number.isFinite(respaldo) && respaldo > 0) valorCop = respaldo;
  }

  return {
    estado,
    enGracia,
    ciclo,
    productId: texto(linea.productId),
    // `latestOrderId` está obsoleto pero lo traen las compras viejas.
    orderId: texto(linea.latestSuccessfulOrderId) ?? texto(datos.latestOrderId),
    venceEn,
    valorCop,
    cuentaOfuscada: texto(registro(datos.externalAccountIdentifiers).obfuscatedExternalAccountId),
    reconocida: datos.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  };
};

/** Lo mismo que calcula la app Android antes de comprar. */
export const cuentaOfuscadaDe = (userId: string): string =>
  createHash('sha256').update(userId, 'utf8').digest('hex');

const igualesEnTiempoConstante = (a: string, b: string): boolean => {
  // Comparar resúmenes de igual largo evita filtrar el largo del secreto.
  const x = createHash('sha256').update(a, 'utf8').digest();
  const y = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(x, y);
};

export const coincideCuentaOfuscada = (userId: string, recibida: unknown): boolean =>
  typeof recibida === 'string' && /^[a-f\d]{64}$/i.test(recibida)
  && igualesEnTiempoConstante(cuentaOfuscadaDe(userId), recibida.toLowerCase());

export const coincideTokenNotificaciones = (esperado: string | undefined, recibido: unknown): boolean =>
  typeof esperado === 'string' && esperado.length >= 16
  && typeof recibido === 'string' && recibido.length > 0
  && igualesEnTiempoConstante(esperado, recibido);

export type NotificacionGoogle =
  | { tipo: 'suscripcion'; paquete: string | null; purchaseToken: string; tipoNotificacion: number | null }
  | { tipo: 'ignorar'; motivo: string };

// RTDN tipo 12: reembolso con revocación. Google deja la suscripción como
// EXPIRED, así que solo la notificación distingue un reembolso de un vencimiento.
export const NOTIFICACION_REVOCADA = 12;

/** Desempaca el push de Pub/Sub: `{ message: { data: base64(JSON) } }`. */
export const leerNotificacionPubSub = (cuerpo: unknown): NotificacionGoogle => {
  const datos = texto(registro(registro(cuerpo).message).data);
  if (!datos) return { tipo: 'ignorar', motivo: 'mensaje sin datos' };
  let carga: Record<string, unknown>;
  try {
    carga = registro(JSON.parse(Buffer.from(datos, 'base64').toString('utf8')));
  } catch {
    return { tipo: 'ignorar', motivo: 'datos ilegibles' };
  }
  const paquete = texto(carga.packageName);
  if (carga.testNotification) return { tipo: 'ignorar', motivo: 'notificación de prueba' };

  // Un reembolso también llega como compra anulada; se reconcilia igual,
  // leyendo el estado real en Google. productType 1 es suscripción.
  const anulada = registro(carga.voidedPurchaseNotification);
  if (texto(anulada.purchaseToken) && Number(anulada.productType) === 1) {
    return { tipo: 'suscripcion', paquete, purchaseToken: texto(anulada.purchaseToken)!, tipoNotificacion: null };
  }

  const suscripcion = registro(carga.subscriptionNotification);
  const purchaseToken = texto(suscripcion.purchaseToken);
  if (!purchaseToken) return { tipo: 'ignorar', motivo: 'no es de suscripción' };
  const tipoNotificacion = Number(suscripcion.notificationType);
  return {
    tipo: 'suscripcion',
    paquete,
    purchaseToken,
    tipoNotificacion: Number.isInteger(tipoNotificacion) ? tipoNotificacion : null,
  };
};
