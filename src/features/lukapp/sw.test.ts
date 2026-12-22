/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

/* El service worker corre aquí de verdad, con una red y un almacén de mentira.
   Lo que hay que cuidar es lo que pasa sin señal, y eso no se ve leyendo el
   archivo: se ve abriendo la app con la red caída. */

const fuente = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
const ORIGEN = 'https://mi.lukapp.app';

const PAGINA = `<html class="es-app"><script type="application/json" id="precargas">{"acceso":["/assets/montar-A.css","/assets/acceso-B.js"],"panel":["/assets/montar-A.css","/assets/panel-C.js"]}</script>
<script type="module" crossorigin src="/assets/index-D.js"></script></html>`;

type Manejador = (evento: Record<string, unknown>) => void;

/** Lo que usa sw.js de CacheStorage: abrir, buscar, listar y borrar. */
class AlmacenDePrueba {
  cajas = new Map<string, Map<string, Response>>();
  private traer: (ruta: string) => Promise<Response>;
  constructor(traer: (ruta: string) => Promise<Response>) { this.traer = traer; }
  private clave = (peticion: string | Request) => new URL(typeof peticion === 'string' ? peticion : peticion.url, ORIGEN).pathname;
  open = async (nombre: string) => {
    if (!this.cajas.has(nombre)) this.cajas.set(nombre, new Map());
    const caja = this.cajas.get(nombre)!;
    return {
      put: async (peticion: string | Request, respuesta: Response) => { caja.set(this.clave(peticion), respuesta); },
      addAll: async (rutas: string[]) => {
        const respuestas = await Promise.all(rutas.map((ruta) => this.traer(ruta)));
        if (respuestas.some((r) => !r.ok)) throw new TypeError('addAll');
        rutas.forEach((ruta, i) => caja.set(this.clave(ruta), respuestas[i]!));
      },
    };
  };
  match = async (peticion: string | Request) => {
    for (const caja of this.cajas.values()) {
      const respuesta = caja.get(this.clave(peticion));
      if (respuesta) return respuesta.clone();
    }
    return undefined;
  };
  keys = async () => [...this.cajas.keys()];
  delete = async (nombre: string) => this.cajas.delete(nombre);
}

const montarSw = (red: (ruta: string, opciones?: RequestInit) => Promise<Response>) => {
  const manejadores = new Map<string, Manejador>();
  const traer = vi.fn(async (peticion: string | { url: string }, opciones?: RequestInit) =>
    red(new URL(typeof peticion === 'string' ? peticion : peticion.url, ORIGEN).pathname, opciones));
  const caches = new AlmacenDePrueba((ruta) => traer(ruta));
  const contexto = {
    self: {
      addEventListener: (tipo: string, manejador: Manejador) => manejadores.set(tipo, manejador),
      location: new URL(ORIGEN),
      clients: { claim: async () => undefined },
      registration: {},
    },
    caches, fetch: traer, Response, URL, setTimeout, Promise, Set, console,
  };
  runInContext(fuente, createContext(contexto));

  const esperar = async (tipo: string) => {
    let trabajo: Promise<unknown> = Promise.resolve();
    manejadores.get(tipo)!({ waitUntil: (p: Promise<unknown>) => { trabajo = p; } });
    await trabajo;
  };
  const pedir = (ruta: string, modo: 'navigate' | 'no-cors' = 'navigate'): Promise<Response> | null => {
    let respuesta: Promise<Response> | null = null;
    manejadores.get('fetch')!({
      request: { method: 'GET', url: new URL(ruta, ORIGEN).href, mode: modo },
      respondWith: (r: Promise<Response>) => { respuesta = r; },
    });
    return respuesta;
  };
  return { caches, traer, esperar, pedir };
};

/** `Response` de Node siempre dice «default»; en el navegador las propias son «basic». */
const propia = (cuerpo: string, estado = 200) => {
  const respuesta = new Response(cuerpo, { status: estado });
  Object.defineProperty(respuesta, 'type', { value: 'basic' });
  return respuesta;
};
const conRed = async (ruta: string) => (ruta === '/app' ? propia(PAGINA) : propia(`contenido de ${ruta}`));

describe('service worker en marcha', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('al instalarse guarda la página de la app y todo el código que ella nombra', async () => {
    const { caches, esperar } = montarSw(conRed);
    await esperar('install');
    const guardados = [...caches.cajas.values()].flatMap((caja) => [...caja.keys()]).sort();
    expect(guardados).toEqual(['/app', '/assets/acceso-B.js', '/assets/index-D.js', '/assets/montar-A.css', '/assets/panel-C.js']);
  });

  it('la primera apertura sin señal después de actualizar abre completa', async () => {
    let hayRed = true;
    const sw = montarSw(async (ruta) => { if (!hayRed) throw new TypeError('Failed to fetch'); return conRed(ruta); });
    // La versión anterior, que `activate` va a borrar.
    await (await sw.caches.open('lukapp-assets-v0.0.1')).put('/assets/index-viejo.js', propia('viejo'));
    await sw.esperar('install');
    await sw.esperar('activate');
    expect(await sw.caches.keys()).not.toContain('lukapp-assets-v0.0.1');

    hayRed = false;
    for (const ruta of ['/app', '/', '/dinero/extractos']) {
      expect(await (await sw.pedir(ruta))!.text()).toBe(PAGINA);
    }
    expect(await (await sw.pedir('/assets/panel-C.js', 'no-cors'))!.text()).toBe('contenido de /assets/panel-C.js');
  });

  it('si no alcanza a guardar todo, no reemplaza la versión que ya funciona', async () => {
    const { caches, esperar } = montarSw(async (ruta) => (ruta === '/assets/panel-C.js' ? propia('', 404) : conRed(ruta)));
    await expect(esperar('install')).rejects.toThrow();
    expect([...caches.cajas.values()].some((caja) => caja.has('/app'))).toBe(false);
  });

  it('con señal abre siempre la última versión', async () => {
    let pagina = PAGINA;
    const sw = montarSw(async (ruta) => (ruta === '/app' ? propia(pagina) : conRed(ruta)));
    await sw.esperar('install');
    pagina = '<html>nueva</html>';
    expect(await (await sw.pedir('/app'))!.text()).toBe('<html>nueva</html>');
  });

  it('con señal muy mala abre la copia guardada en vez de quedarse en blanco', async () => {
    let colgada = false;
    const sw = montarSw(async (ruta) => (colgada ? new Promise<Response>(() => undefined) : conRed(ruta)));
    await sw.esperar('install');
    colgada = true;
    const respuesta = sw.pedir('/mes')!;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await (await respuesta).text()).toBe(PAGINA);
  });

  it('la app instalada en mi.lukapp.app abre su «/» guardado con señal muy mala', async () => {
    let colgada = false;
    const sw = montarSw(async (ruta) => (colgada ? new Promise<Response>(() => undefined) : conRed(ruta)));
    await sw.esperar('install');
    colgada = true;
    const respuesta = sw.pedir('/')!;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await (await respuesta).text()).toBe(PAGINA);
  });

  it('si el servidor falla, usa la copia guardada', async () => {
    let caido = false;
    const sw = montarSw(async (ruta) => (caido ? propia('error', 503) : conRed(ruta)));
    await sw.esperar('install');
    caido = true;
    expect(await (await sw.pedir('/app'))!.text()).toBe(PAGINA);
  });

  it('no se mete con las páginas públicas ni con la API', () => {
    const { pedir } = montarSw(conRed);
    expect(pedir('/blog/calcular-4x1000')).toBeNull();
    expect(pedir('/legal')).toBeNull();
    expect(pedir('/api/visita', 'no-cors')).toBeNull();
  });

  it('un 404 recordado de un archivo con hash se vuelve a preguntar', async () => {
    const opcionesVistas: (RequestInit | undefined)[] = [];
    const sw = montarSw(async (ruta, opciones) => {
      if (ruta !== '/assets/mes-E.js') return conRed(ruta);
      opcionesVistas.push(opciones);
      return opciones?.cache === 'reload' ? propia('ya existe') : propia('', 404);
    });
    expect(await (await sw.pedir('/assets/mes-E.js', 'no-cors'))!.text()).toBe('ya existe');
    expect(opcionesVistas).toHaveLength(2);
  });
});
