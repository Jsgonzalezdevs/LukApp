import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION } from '../version';
import { cabecerasCliente, clienteDeUserAgent, clienteDelNavegador, esClienteApp, esVersionApp, grupoDeCliente, versionDeUserAgent } from './clienteApp';

const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const INSTAGRAM = 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 350.0';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

describe('clienteDeUserAgent', () => {
  it('reconoce la app de Play, también antes de que se presentara', () => {
    expect(clienteDeUserAgent('LukAppAndroid/12.6.0')).toBe('android-play');
    expect(clienteDeUserAgent('okhttp/4.12.0')).toBe('android-play');
  });

  it('separa la app vieja de Expo del navegador de otra app', () => {
    expect(clienteDeUserAgent(`${INSTAGRAM} LukAppNativeAudio/1`)).toBe('app-expo');
    expect(clienteDeUserAgent(INSTAGRAM)).toBe('webview');
  });

  it('de un navegador solo sabe la forma del equipo', () => {
    expect(clienteDeUserAgent(CHROME_ANDROID)).toBe('movil');
    expect(clienteDeUserAgent(MAC)).toBe('escritorio');
    expect(clienteDeUserAgent('curl/8.0')).toBeNull();
    expect(clienteDeUserAgent(undefined)).toBeNull();
  });
});

describe('clienteDelNavegador', () => {
  afterEach(() => vi.unstubAllGlobals());

  const conPantalla = (ua: string, instalada: boolean) => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: ua });
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: instalada && consulta.includes('standalone') }));
  };

  it('distingue la PWA instalada de una pestaña del navegador', () => {
    conPantalla(CHROME_ANDROID, true);
    expect(clienteDelNavegador()).toBe('pwa-movil');
    expect(cabecerasCliente()).toEqual({ 'X-LukApp-Cliente': 'pwa-movil', 'X-LukApp-Version': VERSION });
    conPantalla(MAC, false);
    expect(clienteDelNavegador()).toBe('web-escritorio');
  });

  it('el navegador de otra app no se confunde con la PWA', () => {
    conPantalla(INSTAGRAM, true);
    expect(clienteDelNavegador()).toBe('webview');
  });
});

it('solo acepta valores conocidos en la cabecera', () => {
  expect(esClienteApp('pwa-escritorio')).toBe(true);
  expect(esClienteApp('pwa-nevera')).toBe(false);
  expect(esClienteApp(undefined)).toBe(false);
});

it('lee la versión de la app de Play y rechaza lo que no es una versión', () => {
  expect(versionDeUserAgent('LukAppAndroid/12.6.1')).toBe('12.6.1');
  expect(versionDeUserAgent('LukAppAndroid/12.6.1-debug')).toBe('12.6.1-debug');
  expect(versionDeUserAgent('okhttp/4.12.0')).toBeNull();
  expect(esVersionApp('12.6.1')).toBe(true);
  expect(esVersionApp('12.6.1; drop table')).toBe(false);
});

it('agrupa los tipos de app como los ve quien administra', () => {
  expect(grupoDeCliente('android-play')).toBe('play');
  expect(grupoDeCliente('app-expo')).toBe('play');
  expect(grupoDeCliente('pwa-escritorio')).toBe('pwa');
  expect(grupoDeCliente('web-movil')).toBe('navegador');
  expect(grupoDeCliente('webview')).toBe('otra-app');
  expect(grupoDeCliente('movil')).toBeNull();
  expect(grupoDeCliente(null)).toBeNull();
});
