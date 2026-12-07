import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  configuracionGooglePlay,
  coincideCuentaOfuscada,
  coincideTokenNotificaciones,
  cuentaOfuscadaDe,
  firmarJwtCuentaServicio,
  interpretarSuscripcionGoogle,
  leerNotificacionPubSub,
  leerSuscripcionGoogle,
  obtenerTokenAccesoGoogle,
  reconocerSuscripcionGoogle,
  reiniciarCacheTokenGoogle,
} from './googlePlay';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const clavePrivada = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const cuenta = { client_email: 'lukapp@lukapp-app.iam.gserviceaccount.com', private_key: clavePrivada };
const config = { cuenta, paquete: 'lukApp.App' };

const USUARIO = '5b0c7f3e-1d2a-4c55-9f8e-2a1b3c4d5e6f';
const AHORA = new Date('2026-11-30T12:00:00Z');

const suscripcion = (cambios: Record<string, unknown> = {}, linea: Record<string, unknown> = {}) => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  latestOrderId: 'GPA.0000-viejo',
  externalAccountIdentifiers: { obfuscatedExternalAccountId: cuentaOfuscadaDe(USUARIO) },
  lineItems: [{
    productId: 'lukapp_premium',
    expiryTime: '2026-12-30T12:00:00Z',
    latestSuccessfulOrderId: 'GPA.1234-5678-9012-34567',
    offerDetails: { basePlanId: 'mensual' },
    autoRenewingPlan: { recurringPrice: { currencyCode: 'COP', units: '9900' } },
    ...linea,
  }],
  ...cambios,
});

const respuestaJson = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => reiniciarCacheTokenGoogle());

describe('interpretarSuscripcionGoogle', () => {
  it('lee plan, pedido, vencimiento, precio y cuenta de una suscripción activa', () => {
    expect(interpretarSuscripcionGoogle(suscripcion(), undefined, AHORA)).toEqual({
      estado: 'activa',
      enGracia: false,
      ciclo: 'mensual',
      productId: 'lukapp_premium',
      orderId: 'GPA.1234-5678-9012-34567',
      venceEn: '2026-12-30T12:00:00.000Z',
      valorCop: 9900,
      cuentaOfuscada: cuentaOfuscadaDe(USUARIO),
      reconocida: false,
    });
  });

  it('cuenta la gracia como activa aunque la fecha haya pasado', () => {
    const resultado = interpretarSuscripcionGoogle(
      suscripcion({ subscriptionState: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' }, { expiryTime: '2026-11-29T00:00:00Z' }),
      undefined,
      AHORA,
    );
    expect(resultado).toMatchObject({ estado: 'activa', enGracia: true });
  });

  it('mantiene Premium a quien canceló hasta que vence, y no después', () => {
    const cancelada = suscripcion({ subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' });
    expect(interpretarSuscripcionGoogle(cancelada, undefined, AHORA).estado).toBe('activa');
    expect(interpretarSuscripcionGoogle(cancelada, undefined, new Date('2027-01-01T00:00:00Z')).estado).toBe('vencida');
  });

  it.each([
    ['SUBSCRIPTION_STATE_PENDING', 'pendiente'],
    ['SUBSCRIPTION_STATE_ON_HOLD', 'en_espera'],
    ['SUBSCRIPTION_STATE_PAUSED', 'en_espera'],
    ['SUBSCRIPTION_STATE_EXPIRED', 'vencida'],
    ['SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED', 'vencida'],
    ['SUBSCRIPTION_STATE_INVENTADO', 'pendiente'],
  ])('traduce %s a %s', (estadoGoogle, esperado) => {
    expect(interpretarSuscripcionGoogle(suscripcion({ subscriptionState: estadoGoogle }), undefined, AHORA).estado)
      .toBe(esperado);
  });

  it('reconoce el plan anual y rechaza planes base desconocidos', () => {
    expect(interpretarSuscripcionGoogle(suscripcion({}, { offerDetails: { basePlanId: 'anual' } }), undefined, AHORA).ciclo)
      .toBe('anual');
    expect(interpretarSuscripcionGoogle(suscripcion({}, { offerDetails: { basePlanId: 'semanal' } }), undefined, AHORA).ciclo)
      .toBeNull();
  });

  it('usa el precio del plan si Google cobra en otra moneda o no trae precio', () => {
    const precios = { mensualCop: 9900, anualCop: 79900 };
    const enDolares = suscripcion({}, {
      offerDetails: { basePlanId: 'anual' },
      autoRenewingPlan: { recurringPrice: { currencyCode: 'USD', units: '19', nanos: 990000000 } },
    });
    expect(interpretarSuscripcionGoogle(enDolares, precios, AHORA).valorCop).toBe(79900);
    expect(interpretarSuscripcionGoogle(enDolares, undefined, AHORA).valorCop).toBeNull();
    expect(interpretarSuscripcionGoogle(suscripcion({}, { autoRenewingPlan: undefined }), precios, AHORA).valorCop).toBe(9900);
  });

  it('cae al latestOrderId obsoleto y marca la compra reconocida', () => {
    const resultado = interpretarSuscripcionGoogle(
      suscripcion({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' }, { latestSuccessfulOrderId: undefined }),
      undefined,
      AHORA,
    );
    expect(resultado).toMatchObject({ orderId: 'GPA.0000-viejo', reconocida: true });
  });

  it('no revienta con respuestas vacías', () => {
    expect(interpretarSuscripcionGoogle(null, undefined, AHORA)).toMatchObject({
      estado: 'pendiente', ciclo: null, orderId: null, cuentaOfuscada: null,
    });
  });
});

describe('cuenta ofuscada', () => {
  it('es el sha256 en hex del id de Supabase', () => {
    expect(cuentaOfuscadaDe('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('solo coincide con la cuenta que compró', () => {
    const recibida = cuentaOfuscadaDe(USUARIO);
    expect(coincideCuentaOfuscada(USUARIO, recibida)).toBe(true);
    expect(coincideCuentaOfuscada(USUARIO, recibida.toUpperCase())).toBe(true);
    expect(coincideCuentaOfuscada('otro-usuario', recibida)).toBe(false);
    expect(coincideCuentaOfuscada(USUARIO, null)).toBe(false);
    expect(coincideCuentaOfuscada(USUARIO, USUARIO)).toBe(false);
  });
});

describe('credenciales de la cuenta de servicio', () => {
  it('acepta el JSON en base64 y usa el paquete por defecto', () => {
    const base64 = Buffer.from(JSON.stringify({ ...cuenta, token_uri: 'https://malo.example/token' })).toString('base64');
    expect(configuracionGooglePlay({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: base64 })).toEqual(config);
    expect(configuracionGooglePlay({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: base64, GOOGLE_PLAY_PACKAGE: 'otro.paquete' }).paquete)
      .toBe('otro.paquete');
  });

  it('falla con un mensaje claro si falta o está dañada', () => {
    expect(() => configuracionGooglePlay({})).toThrow('Falta GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
    expect(() => configuracionGooglePlay({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: 'no-es-json' })).toThrow('no es un JSON válido');
    expect(() => configuracionGooglePlay({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{"client_email":"x"}' })).toThrow('client_email y private_key');
  });

  it('firma un JWT RS256 que verifica con la clave pública', () => {
    const jwt = firmarJwtCuentaServicio(cuenta, 1_800_000_000);
    const [cabecera, reclamos, firma] = jwt.split('.');
    expect(JSON.parse(Buffer.from(cabecera, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(reclamos, 'base64url').toString())).toEqual({
      iss: cuenta.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    expect(verify('RSA-SHA256', Buffer.from(`${cabecera}.${reclamos}`), publicKey, Buffer.from(firma, 'base64url'))).toBe(true);
    expect(verify('RSA-SHA256', Buffer.from(`${cabecera}.x${reclamos}`), publicKey, Buffer.from(firma, 'base64url'))).toBe(false);
  });

  it('pide el token una vez y lo reutiliza hasta que está por vencer', async () => {
    const fetchFalso = vi.fn(async () => respuestaJson({ access_token: 'ya29.token', expires_in: 3600 }));
    const ahora = Date.parse('2026-11-30T12:00:00Z');
    await expect(obtenerTokenAccesoGoogle(config, fetchFalso, ahora)).resolves.toBe('ya29.token');
    await obtenerTokenAccesoGoogle(config, fetchFalso, ahora + 30 * 60_000);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await obtenerTokenAccesoGoogle(config, fetchFalso, ahora + 59.5 * 60_000);
    expect(fetchFalso).toHaveBeenCalledTimes(2);

    const [url, opciones] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://oauth2.googleapis.com/token');
    const formulario = new URLSearchParams(String(opciones.body));
    expect(formulario.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    expect(formulario.get('assertion')?.split('.')).toHaveLength(3);
  });

  it('guarda un token por alcance: el de reportes no sirve para cobros', async () => {
    let n = 0;
    const fetchFalso = vi.fn(async () => respuestaJson({ access_token: `ya29.${++n}`, expires_in: 3600 }));
    const ahora = Date.parse('2026-11-30T12:00:00Z');
    await expect(obtenerTokenAccesoGoogle(config, fetchFalso, ahora)).resolves.toBe('ya29.1');
    await expect(obtenerTokenAccesoGoogle(config, fetchFalso, ahora, 'https://www.googleapis.com/auth/devstorage.read_only')).resolves.toBe('ya29.2');
    await expect(obtenerTokenAccesoGoogle(config, fetchFalso, ahora)).resolves.toBe('ya29.1');
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it('rechaza credenciales que Google no acepta', async () => {
    const fetchFalso = vi.fn(async () => respuestaJson({ error: 'invalid_grant' }, 400));
    await expect(obtenerTokenAccesoGoogle(config, fetchFalso)).rejects.toMatchObject({ status: 503 });
  });
});

describe('API de Google Play', () => {
  const fetchConToken = (respuesta: () => Response) => vi.fn(async (url: string | URL | Request) =>
    String(url).startsWith('https://oauth2.googleapis.com/') ? respuestaJson({ access_token: 'ya29.t', expires_in: 3600 }) : respuesta());

  it('lee subscriptionsv2 del paquete con el token de acceso', async () => {
    const fetchFalso = fetchConToken(() => respuestaJson(suscripcion()));
    await expect(leerSuscripcionGoogle(config, 'token/raro', fetchFalso)).resolves.toMatchObject({ latestOrderId: 'GPA.0000-viejo' });
    const [url, opciones] = fetchFalso.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/lukApp.App/purchases/subscriptionsv2/tokens/token%2Fraro');
    expect((opciones.headers as Record<string, string>).Authorization).toBe('Bearer ya29.t');
  });

  it('reconoce por productId con la API v1', async () => {
    const fetchFalso = fetchConToken(() => new Response('', { status: 200 }));
    await reconocerSuscripcionGoogle(config, 'lukapp_premium', 'tok', fetchFalso);
    const [url, opciones] = fetchFalso.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/lukApp.App/purchases/subscriptions/lukapp_premium/tokens/tok:acknowledge');
    expect(opciones.method).toBe('POST');
  });

  it('expone el código HTTP cuando Google no encuentra la compra', async () => {
    const fetchFalso = fetchConToken(() => respuestaJson({ error: {} }, 410));
    await expect(leerSuscripcionGoogle(config, 'tok', fetchFalso)).rejects.toMatchObject({ status: 410 });
  });
});

describe('notificaciones en tiempo real', () => {
  const empaquetar = (carga: unknown) => ({
    message: { data: Buffer.from(JSON.stringify(carga)).toString('base64'), messageId: '1' },
    subscription: 'projects/lukapp-app/subscriptions/rtdn',
  });

  it('extrae el purchaseToken y el tipo de una notificación de suscripción', () => {
    expect(leerNotificacionPubSub(empaquetar({
      packageName: 'lukApp.App',
      subscriptionNotification: { notificationType: 2, purchaseToken: 'tok-123', subscriptionId: 'lukapp_premium' },
    }))).toEqual({ tipo: 'suscripcion', paquete: 'lukApp.App', purchaseToken: 'tok-123', tipoNotificacion: 2 });
  });

  it('reconcilia también las compras de suscripción anuladas', () => {
    expect(leerNotificacionPubSub(empaquetar({
      packageName: 'lukApp.App',
      voidedPurchaseNotification: { purchaseToken: 'tok-9', orderId: 'GPA.1', productType: 1 },
    }))).toMatchObject({ tipo: 'suscripcion', purchaseToken: 'tok-9', tipoNotificacion: null });
  });

  it('ignora pruebas, compras únicas y mensajes dañados', () => {
    expect(leerNotificacionPubSub(empaquetar({ packageName: 'lukApp.App', testNotification: { version: '1.0' } })).tipo).toBe('ignorar');
    expect(leerNotificacionPubSub(empaquetar({ oneTimeProductNotification: { purchaseToken: 'x' } })).tipo).toBe('ignorar');
    expect(leerNotificacionPubSub({ message: { data: '%%%' } }).tipo).toBe('ignorar');
    expect(leerNotificacionPubSub({}).tipo).toBe('ignorar');
    expect(leerNotificacionPubSub(null).tipo).toBe('ignorar');
  });

  it('compara el token de Pub/Sub solo si está configurado y es igual', () => {
    const secreto = 'un-token-largo-de-pubsub-123';
    expect(coincideTokenNotificaciones(secreto, secreto)).toBe(true);
    expect(coincideTokenNotificaciones(secreto, `${secreto}x`)).toBe(false);
    expect(coincideTokenNotificaciones(secreto, undefined)).toBe(false);
    expect(coincideTokenNotificaciones(secreto, [secreto])).toBe(false);
    expect(coincideTokenNotificaciones(undefined, '')).toBe(false);
    expect(coincideTokenNotificaciones('corto', 'corto')).toBe(false);
  });
});
