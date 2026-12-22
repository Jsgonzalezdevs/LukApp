type VentanaLukApp = Window & { __LUKAPP_NATIVE__?: boolean };

/**
 * Si LukApp se abrió como aplicación y no como página: instalada en la pantalla
 * de inicio (`display-mode`, o `standalone` en el Safari de iPhone) o dentro de
 * la app envoltorio, que deja su marca en `__LUKAPP_NATIVE__`.
 *
 * index.html repite esta misma pregunta en su script de arranque, porque la
 * necesita antes de que llegue ningún módulo.
 */
export const esPwaInstalada = (): boolean =>
  (window as VentanaLukApp).__LUKAPP_NATIVE__ === true ||
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
