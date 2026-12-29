/**
 * Mide en el teléfono de cada quien qué tan rápido carga LukApp, si la página
 * salta y cuánto JavaScript tuvo que bajar, y lo manda al borde de Vercel al
 * cerrar o esconder la pestaña.
 *
 * Este archivo se pide con `import()` desde main.tsx: medir no puede sumarle
 * peso a lo que se está midiendo. `web-vitals` lee las entradas que el
 * navegador ya guardó, así que llegar unos milisegundos tarde no pierde el LCP.
 *
 * No viaja nada de la persona: ni cuenta, ni IP, ni URL completa. El tipo de
 * dispositivo lo deduce el borde del user agent y lo descarta ahí mismo.
 */
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';
import { VERSION } from '../version';
import { esDominioAppPrincipal } from '../features/lukapp/lib/dominios';
import { esPwaInstalada } from './pwaInstalada';
import { pantallaInicial } from '../arranque/pantallaInicial';
import { rechazoAnalitica } from './visita';
import {
  CONEXIONES,
  NAVEGACIONES,
  type Conexion,
  type MetricaWeb,
  type MuestraWeb,
  type Navegacion,
  type Superficie,
  redondearValor,
} from './rendimientoWeb';

const RUTA = '/api/rendimiento';

const RUTAS_INTERNAS = ['/superadmin', '/estadisticas'];

/**
 * La misma decisión que toma el arranque, para que «portada» en el panel sea lo
 * que de verdad se vio. Las páginas de producto y las legales cuentan con el
 * blog: son contenido, y sumadas a la app la harían ver más rápida de lo que es.
 */
export const superficieDe = (
  ruta: string,
  contexto: { dominioApp: boolean; instalada: boolean },
): Superficie | null => {
  const limpia = ruta.replace(/\/+$/, '') || '/';
  if (RUTAS_INTERNAS.some((r) => limpia === r || limpia.startsWith(`${r}/`))) return null;
  const pantalla = pantallaInicial(limpia, contexto);
  return pantalla === 'portada' || pantalla === 'app' ? pantalla : 'blog';
};

type RecursoCargado = Pick<PerformanceResourceTiming, 'name' | 'startTime' | 'encodedBodySize' | 'decodedBodySize'>;

/** Por debajo de esto un archivo puede pesar lo mismo comprimido que sin comprimir. */
const BYTES_QUE_SIEMPRE_COMPRIMEN = 10 * 1024;

/**
 * KB comprimidos de JavaScript propio pedidos antes de que terminara la carga.
 * Se usa el tamaño codificado y no lo transferido: si vino de caché lo
 * transferido es 0, pero el teléfono igual tuvo que leerlo y ejecutarlo.
 * Devuelve null si el navegador no reporta tamaños, para no mandar un 0 falso.
 *
 * También devuelve null si el código salió de la copia del service worker: ahí
 * el navegador dice que lo codificado pesa igual que lo descomprimido, y el
 * panel de 300 KB aparecía como 977 sin haber bajado nada.
 */
export const kbDeJsInicial = (recursos: readonly RecursoCargado[], hasta: number, origen: string): number | null => {
  let bytes = 0;
  for (const recurso of recursos) {
    if (recurso.startTime > hasta) continue;
    let url: URL;
    try {
      url = new URL(recurso.name);
    } catch {
      continue;
    }
    if (url.origin !== origen || !url.pathname.endsWith('.js')) continue;
    if (recurso.encodedBodySize > BYTES_QUE_SIEMPRE_COMPRIMEN && recurso.encodedBodySize >= recurso.decodedBodySize) return null;
    bytes += recurso.encodedBodySize || 0;
  }
  return bytes > 0 ? redondearValor('JS', bytes / 1024) : null;
};

const navegacionDe = (tipo: string | undefined): Navegacion | null => {
  const normal = tipo === 'back_forward' ? 'back-forward' : tipo;
  return (NAVEGACIONES as readonly string[]).includes(normal ?? '') ? (normal as Navegacion) : null;
};

const conexionActual = (): Conexion | null => {
  const tipo = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  return (CONEXIONES as readonly string[]).includes(tipo ?? '') ? (tipo as Conexion) : null;
};

const nuevaVista = (): string => {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

const mandar = (cuerpo: string): void => {
  try {
    // sendBeacon sobrevive a que cierren la pestaña, que es justo cuando se
    // manda: CLS e INP solo son definitivos cuando la página se esconde.
    if (typeof navigator.sendBeacon === 'function'
      && navigator.sendBeacon(RUTA, new Blob([cuerpo], { type: 'application/json' }))) return;
    void fetch(RUTA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, keepalive: true })
      .catch(() => undefined);
  } catch {
    // Medir jamás puede romper la página de nadie.
  }
};

export const medirRendimiento = (): void => {
  const instalada = esPwaInstalada();
  const superficie = superficieDe(window.location.pathname, { dominioApp: esDominioAppPrincipal(), instalada });
  if (!superficie) return;

  let vista = nuevaVista();
  const cola = new Map<MetricaWeb, MuestraWeb>();

  const encolar = (metrica: Metric) => {
    cola.set(metrica.name as MetricaWeb, {
      metrica: metrica.name as MetricaWeb,
      valor: redondearValor(metrica.name as MetricaWeb, metrica.value),
      navegacion: navegacionDe(metrica.navigationType),
    });
  };

  onLCP(encolar);
  onCLS(encolar);
  onINP(encolar);
  onFCP(encolar);
  onTTFB(encolar);

  const medirJs = () => {
    const navegacion = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (!navegacion?.loadEventEnd) return;
    const kb = kbDeJsInicial(
      performance.getEntriesByType('resource') as PerformanceResourceTiming[],
      navegacion.loadEventEnd,
      window.location.origin,
    );
    if (kb !== null) cola.set('JS', { metrica: 'JS', valor: kb, navegacion: navegacionDe(navegacion.type) });
  };
  // `loadEventEnd` vale 0 mientras el evento load corre: se lee en la tarea siguiente.
  if (document.readyState === 'complete') setTimeout(medirJs, 0);
  else window.addEventListener('load', () => setTimeout(medirJs, 0), { once: true });

  // web-vitals escucha este mismo evento en fase de captura sobre window, así
  // que cuando este manejador corre ya entregó el CLS y el INP finales.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || cola.size === 0) return;
    // El aviso de la portada puede responderse después de empezar a medir.
    if (rechazoAnalitica()) {
      cola.clear();
      return;
    }
    mandar(JSON.stringify({
      vista,
      superficie,
      version: VERSION,
      conexion: conexionActual(),
      instalada,
      muestras: [...cola.values()],
    }));
    cola.clear();
  });

  // Volver con el botón atrás desde la caché del navegador es otra carga:
  // web-vitals la mide de nuevo y no debe mezclarse con la anterior.
  window.addEventListener('pageshow', (evento) => {
    if (evento.persisted) vista = nuevaVista();
  });
};
