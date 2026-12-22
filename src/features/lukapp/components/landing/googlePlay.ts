/**
 * La ficha de LukApp en Google Play. El paquete es el `applicationId` de
 * apps/android/app/build.gradle.kts, el que quedó registrado en Play Console:
 * si algún día cambia, este enlace llevaría a una ficha que no existe.
 */
export const URL_GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=lukApp.App';

/** El distintivo oficial en español latino, tal como lo entrega Google. */
export const IMAGEN_GOOGLE_PLAY = '/tiendas/google-play.webp';

type VentanaLukApp = Window & { __LUKAPP_NATIVE__?: boolean };

/** Dentro de la app de Play la web se ve en un WebView que se declara Android,
 * pero quien está ahí ya instaló LukApp: invitarlo a descargarla sobra. */
export const enAppNativa = (): boolean =>
  typeof window !== 'undefined' && (window as VentanaLukApp).__LUKAPP_NATIVE__ === true;

/**
 * Si quien visita la portada puede instalar la app de Android. Mira el agente
 * de usuario y no `userAgentData` porque Firefox y Samsung Internet no lo
 * tienen, y todos los navegadores de Android siguen nombrando «Android» en el
 * agente. Un Android que pide la versión de escritorio deja de nombrarlo y
 * ve la portada de computador, que es lo que pidió.
 *
 * El primer fotograma de index.html repite este criterio en su script del
 * hero; si cambia aquí, cámbialo allá.
 */
export const esAndroid = (agente = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean =>
  /Android/i.test(agente) && !enAppNativa();
