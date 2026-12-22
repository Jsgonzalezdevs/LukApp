/**
 * Cuánto pesa lo que un teléfono tiene que bajar antes de poder usar LukApp.
 *
 * Se calcula en cada build a partir del grafo de Vite: la entrada, lo que monta
 * cada pantalla (MODULOS_DE_ARRANQUE) y todo lo que eso importa de forma
 * estática. Se mide aparte la portada y el panel, porque desde v12.15.1 cada una
 * baja solo lo suyo. Lo demás queda como «diferido»: también cuesta, pero no
 * frena la apertura. El resultado sale como `rendimiento-build.json` en `dist/`
 * y el superadmin lo lee de ahí.
 *
 * Se reportan los bytes crudos, en gzip y en brotli. Vercel sirve brotli a los
 * navegadores que lo aceptan, así que ese es el número que más se parece a lo
 * que viaja por la red.
 */
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { MODULOS_DE_ARRANQUE } from './arranque.ts';
import { archivoDeModulo, archivosPara, entradasDe, type ArchivoDelBundle, type Bundle } from './grafo.ts';

export interface PesoArchivo {
  archivo: string;
  bytes: number;
  gzip: number;
  brotli: number;
}

export interface PesoGrupo {
  archivos: PesoArchivo[];
  bytes: number;
  gzip: number;
  brotli: number;
}

export interface PesoInicial {
  version: string;
  generadoEn: string;
  /** Lo que baja la portada antes de responder: entrada, montaje y sus importaciones estáticas. */
  jsInicial: PesoGrupo;
  cssInicial: PesoGrupo;
  /** Lo mismo para quien ya tiene la sesión abierta y entra directo al panel. */
  jsPanel: PesoGrupo;
  html: PesoArchivo | null;
  /** El resto del JS: pantallas y librerías que se piden cuando hacen falta. */
  jsDiferido: { archivos: number; bytes: number; gzip: number };
}

const contenidoDe = (archivo: ArchivoDelBundle): Uint8Array => {
  const crudo = archivo.type === 'chunk' ? archivo.code ?? '' : archivo.source ?? '';
  return typeof crudo === 'string' ? Buffer.from(crudo, 'utf8') : crudo;
};

const pesar = (archivo: ArchivoDelBundle): PesoArchivo => {
  const datos = contenidoDe(archivo);
  return {
    archivo: archivo.fileName,
    bytes: datos.byteLength,
    gzip: gzipSync(datos, { level: 9 }).byteLength,
    brotli: brotliCompressSync(datos, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength,
  };
};

const sumar = (archivos: PesoArchivo[]): PesoGrupo => ({
  // Los más pesados arriba: son los candidatos obvios a dividir o diferir.
  archivos: [...archivos].sort((a, b) => b.brotli - a.brotli),
  bytes: archivos.reduce((t, a) => t + a.bytes, 0),
  gzip: archivos.reduce((t, a) => t + a.gzip, 0),
  brotli: archivos.reduce((t, a) => t + a.brotli, 0),
});

export const calcularPesoInicial = (
  bundle: Bundle,
  version: string,
  ahora: Date = new Date(),
): PesoInicial => {
  const archivos = Object.values(bundle);
  const porNombre = new Map(archivos.map((a) => [a.fileName, a]));
  const pesarTodos = (nombres: readonly string[]) =>
    sumar(nombres.filter((n) => porNombre.has(n)).map((n) => pesar(porNombre.get(n)!)));

  const paraAbrir = (modulos: readonly string[]) =>
    archivosPara(bundle, [...entradasDe(bundle), ...modulos.map((m) => archivoDeModulo(bundle, m))]);
  const portada = paraAbrir(MODULOS_DE_ARRANQUE.portada);
  const panel = paraAbrir(MODULOS_DE_ARRANQUE.panel);

  const deArranque = new Set([...portada.js, ...panel.js]);
  const diferidos = archivos.filter((a) => a.type === 'chunk' && !deArranque.has(a.fileName));
  const html = porNombre.get('index.html');

  return {
    version,
    generadoEn: ahora.toISOString(),
    jsInicial: pesarTodos(portada.js),
    cssInicial: pesarTodos(portada.css),
    jsPanel: pesarTodos(panel.js),
    html: html ? pesar(html) : null,
    jsDiferido: {
      archivos: diferidos.length,
      bytes: diferidos.reduce((t, a) => t + contenidoDe(a).byteLength, 0),
      gzip: diferidos.reduce((t, a) => t + gzipSync(contenidoDe(a), { level: 9 }).byteLength, 0),
    },
  };
};

export const ARCHIVO_PESO_INICIAL = 'rendimiento-build.json';

/**
 * Corre al final del build, cuando el HTML ya está generado y los nombres con
 * hash son definitivos. En desarrollo no hace nada: allí no hay bundle.
 */
export const pluginPesoInicial = (version: string): Plugin => ({
  name: 'lukapp:peso-inicial',
  apply: 'build',
  enforce: 'post',
  generateBundle(_opciones, bundle) {
    const peso = calcularPesoInicial(bundle as unknown as Bundle, version);
    this.emitFile({ type: 'asset', fileName: ARCHIVO_PESO_INICIAL, source: `${JSON.stringify(peso, null, 2)}\n` });
    const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
    this.info(`JS de la portada: ${kb(peso.jsInicial.brotli)} brotli (${kb(peso.jsInicial.bytes)} sin comprimir, ${peso.jsInicial.archivos.length} archivos)`);
    this.info(`JS del panel: ${kb(peso.jsPanel.brotli)} brotli (${kb(peso.jsPanel.bytes)} sin comprimir, ${peso.jsPanel.archivos.length} archivos)`);
  },
});
