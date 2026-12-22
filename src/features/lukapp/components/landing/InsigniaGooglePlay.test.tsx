import { existsSync, readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hero } from './Hero';
import { InsigniaGooglePlay } from './InsigniaGooglePlay';
import { IMAGEN_GOOGLE_PLAY, URL_GOOGLE_PLAY, esAndroid } from './googlePlay';

/* El teléfono del hero anima con IntersectionObserver, que jsdom no tiene, y
   aquí solo importa lo que rodea a los botones. */
vi.mock('./MockupTelefono', () => ({ MockupTelefono: () => null }));

const AGENTES = {
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  samsungAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

type VentanaLukApp = Window & { __LUKAPP_NATIVE__?: boolean };

const fingirAgente = (agente: string) => vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(agente);

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as VentanaLukApp).__LUKAPP_NATIVE__;
});

describe('el enlace a Google Play', () => {
  it('lleva a la ficha del paquete que Android publica en Play', () => {
    const gradle = readFileSync('apps/android/app/build.gradle.kts', 'utf8');
    const paquete = gradle.match(/applicationId = "([^"]+)"/)?.[1];
    expect(paquete).toBeTruthy();
    expect(URL_GOOGLE_PLAY).toBe(`https://play.google.com/store/apps/details?id=${paquete}`);
  });

  it('sirve el distintivo oficial desde public/, sin pérdida y con su proporción', () => {
    const ruta = `public${IMAGEN_GOOGLE_PLAY}`;
    expect(existsSync(ruta)).toBe(true);
    const webp = readFileSync(ruta);
    // «VP8L» es el WebP sin pérdida: el distintivo no puede salir retocado.
    expect(webp.toString('latin1', 8, 16)).toBe('WEBPVP8L');
    // Ancho y alto del encabezado: los mismos que declara el <img> y que el PNG de Google.
    const medidas = webp.readUInt32LE(21);
    expect([(medidas & 0x3fff) + 1, ((medidas >> 14) & 0x3fff) + 1]).toEqual([646, 250]);
    const original = readFileSync('public/tiendas/google-play.png');
    expect([original.readUInt32BE(16), original.readUInt32BE(20)]).toEqual([646, 250]);
  });
});

describe('esAndroid', () => {
  it('reconoce Chrome, Firefox y Samsung Internet en Android', () => {
    expect(esAndroid(AGENTES.chromeAndroid)).toBe(true);
    expect(esAndroid(AGENTES.firefoxAndroid)).toBe(true);
    expect(esAndroid(AGENTES.samsungAndroid)).toBe(true);
  });

  it('no confunde un iPhone ni un computador con un Android', () => {
    expect(esAndroid(AGENTES.iphone)).toBe(false);
    expect(esAndroid(AGENTES.mac)).toBe(false);
    expect(esAndroid(AGENTES.windows)).toBe(false);
  });

  it('dentro de la app de Play no cuenta, aunque el WebView diga Android', () => {
    (window as VentanaLukApp).__LUKAPP_NATIVE__ = true;
    expect(esAndroid(AGENTES.chromeAndroid)).toBe(false);
  });
});

describe('InsigniaGooglePlay', () => {
  it('es un enlace a la ficha con el distintivo y su texto', () => {
    render(<InsigniaGooglePlay className="pie-tienda" />);

    const enlace = screen.getByRole('link', { name: 'Descargar en Google Play' });
    expect(enlace).toHaveAttribute('href', URL_GOOGLE_PLAY);
    // En la misma pestaña: en Android el enlace lo abre la app de Play Store.
    expect(enlace).not.toHaveAttribute('target');
    expect(screen.getByRole('img', { name: 'Descargar en Google Play' })).toHaveAttribute('src', IMAGEN_GOOGLE_PLAY);
    expect(enlace.parentElement).toHaveClass('pie-tienda');
  });

  it('en el pie espera a que se acerque para descargar la imagen', () => {
    render(<InsigniaGooglePlay className="pie-tienda" diferida />);
    expect(screen.getByRole('img', { name: 'Descargar en Google Play' })).toHaveAttribute('loading', 'lazy');
  });

  it('no aparece dentro de la app de Play', () => {
    (window as VentanaLukApp).__LUKAPP_NATIVE__ = true;
    const { container } = render(<InsigniaGooglePlay className="pie-tienda" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('el distintivo en el hero', () => {
  const piezasDelHero = () => {
    const tienda = document.querySelector('.hero-tienda');
    const botones = document.querySelector('.hero-ctas');
    const empezar = screen.getByRole('button', { name: 'Empieza gratis' });
    expect(tienda).not.toBeNull();
    expect(botones).not.toBeNull();
    return { tienda: tienda!, botones: botones!, empezar };
  };

  it('en un computador va debajo de los botones, chico, y «Empieza gratis» sigue siendo la acción principal', () => {
    fingirAgente(AGENTES.windows);
    render(<Hero />);

    const { tienda, botones, empezar } = piezasDelHero();
    expect(botones.nextElementSibling).toBe(tienda);
    expect(tienda).not.toHaveClass('destacada');
    expect(empezar).toHaveClass('boton-pill', 'grande');
  });

  it('en un Android va primero, destacado, y «Empieza gratis» pasa a secundario', () => {
    fingirAgente(AGENTES.chromeAndroid);
    render(<Hero />);

    const { tienda, botones, empezar } = piezasDelHero();
    expect(tienda.nextElementSibling).toBe(botones);
    expect(tienda).toHaveClass('destacada');
    expect(empezar).toHaveClass('boton-secundario', 'grande');
    expect(empezar).not.toHaveClass('boton-pill');
  });
});

describe('el primer fotograma de index.html', () => {
  const html = readFileSync('index.html', 'utf8');

  it('ya trae el distintivo, para que el hero no salte al cargar React', () => {
    expect(html).toContain(`href="${URL_GOOGLE_PLAY}"`);
    expect(html).toContain(`src="${IMAGEN_GOOGLE_PLAY}"`);
    expect(html).toContain('alt="Descargar en Google Play"');
  });

  it('lo acomoda para Android con el mismo criterio que esAndroid()', () => {
    expect(esAndroid.toString()).toContain('/Android/i');
    expect(html).toContain('/Android/i.test(navigator.userAgent)');
    expect(html).toContain("tienda.className = 'hero-tienda destacada'");
    expect(html).toContain("botones.firstElementChild.className = 'boton-secundario grande'");
  });
});
