import type { TarjetaAnual } from './resumenAnio';
import { formatCop } from './formatCop';

/** El link que acompaña la imagen cuando se comparte. */
export const LINK_LUKAPP = 'https://lukapp.app';

type Cierre = Extract<TarjetaAnual, { tipo: 'cierre' }>;

const ANCHO = 1080;
const ALTO = 1920;

const cargarImagen = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    // Sin Luki la imagen igual sirve: mejor compartir sin nutria que no compartir.
    img.onerror = () => resolve(null);
    img.src = src;
  });

/** Achica la letra hasta que el texto quepa en `max` píxeles de ancho. */
const ajustar = (ctx: CanvasRenderingContext2D, texto: string, peso: number, tam: number, max: number): void => {
  let t = tam;
  do {
    ctx.font = `${peso} ${t}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    t -= 4;
  } while (ctx.measureText(texto).width > max && t > 20);
};

const rectRedondo = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

/**
 * La última tarjeta del Wrapped, dibujada a mano en un canvas vertical
 * (1080×1920, el tamaño de un estado o historia).
 *
 * Se dibuja en vez de "fotografiar" el DOM: así no depende de una librería
 * de capturas, ni de que los desenfoques y degradados animados del fondo se
 * dejen copiar igual en todos los navegadores.
 */
export const dibujarImagenCierre = async (
  cierre: Cierre,
  nombreCategoria: string | null,
): Promise<Blob | null> => {
  const canvas = document.createElement('canvas');
  canvas.width = ANCHO;
  canvas.height = ALTO;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0b0b12';
  ctx.fillRect(0, 0, ANCHO, ALTO);
  const mancha = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ANCHO, ALTO);
  };
  mancha(150, 250, 1100, 'rgba(109,40,217,0.95)');
  mancha(1000, 1750, 1000, 'rgba(219,39,119,0.85)');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 40px system-ui, -apple-system, sans-serif';
  ctx.fillText('L U K A P P   W R A P P E D', ANCHO / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 190px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(cierre.anio), ANCHO / 2, 380);

  const luki = await cargarImagen('/brand/luki-bailando.webp');
  if (luki) ctx.drawImage(luki, ANCHO / 2 - 210, 430, 420, 420);

  // La tarjeta de vidrio con las cifras, igual a la de la pantalla.
  const x = 90;
  const y = 900;
  const w = ANCHO - 180;
  const h = 760;
  rectRedondo(ctx, x, y, w, h, 56);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 38px system-ui, -apple-system, sans-serif';
  ctx.fillText('MI PERSONALIDAD FINANCIERA', ANCHO / 2, y + 95);
  ctx.fillStyle = '#fde047';
  ajustar(ctx, cierre.personalidad.nombre, 900, 96, w - 80);
  ctx.fillText(cierre.personalidad.nombre, ANCHO / 2, y + 205);

  const datos: [string, string, string][] = [
    ['Entró', formatCop(cierre.totals.ingresos), '#b6f246'],
    ['Salió', formatCop(cierre.totals.gastos), '#ff5c92'],
    ['Balance', formatCop(cierre.totals.balance), '#ffffff'],
    ['Categoría top', nombreCategoria ?? '—', '#ffffff'],
  ];
  datos.forEach(([etiqueta, valor, color], i) => {
    const cx = x + (i % 2 === 0 ? w / 4 : (3 * w) / 4);
    const cy = y + 340 + Math.floor(i / 2) * 210;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '500 36px system-ui, -apple-system, sans-serif';
    ctx.fillText(etiqueta, cx, cy);
    ctx.fillStyle = color;
    ajustar(ctx, valor, 800, 58, w / 2 - 50);
    ctx.fillText(valor, cx, cy + 75);
  });

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 52px system-ui, -apple-system, sans-serif';
  ctx.fillText('Haz el tuyo en lukapp.app', ANCHO / 2, 1790);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92));
};
