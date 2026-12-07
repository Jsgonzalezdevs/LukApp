/**
 * Cuánto pesa lo que un teléfono tiene que bajar antes de ver LukApp.
 *
 * Se calcula en cada build a partir del grafo de Vite: el archivo de entrada
 * más todo lo que importa de forma estática (lo que el HTML precarga). Lo que
 * se pide con `import()` queda aparte como «diferido»: también cuesta, pero no
 * frena el primer pintado. El resultado sale como `rendimiento-build.json` en
 * `dist/` y el superadmin lo lee de ahí.
 *
 * Se reportan los bytes crudos, en gzip y en brotli. Vercel sirve brotli a los
 * navegadores que lo aceptan, así que ese es el número que más se parece a lo
 * que viaja por la red.
 */
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/** Lo mínimo de un archivo del bundle que hace falta aquí; así se prueba sin Vite. */
export interface ArchivoDelBundle {
  type: 'chunk' | 'asset';
  fileName: string;
  code?: string;
  source?: string | Uint8Array;
  isEntry?: boolean;
  imports?: readonly string[];
  viteMetadata?: { importedCss?: ReadonlySet<string> };
}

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
  /** JS que bloquea el primer pintado: entrada + importaciones estáticas. */
  jsInicial: PesoGrupo;
  cssInicial: PesoGrupo;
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
  bundle: Readonly<Record<string, ArchivoDelBundle>>,
  version: string,
  ahora: Date = new Date(),
): PesoInicial => {
  const archivos = Object.values(bundle);
  const porNombre = new Map(archivos.map((a) => [a.fileName, a]));

  // Recorre las importaciones estáticas desde cada entrada: eso es lo que el
  // navegador necesita antes de poder ejecutar la app.
  const iniciales = new Set<string>();
  const pendientes = archivos.filter((a) => a.type === 'chunk' && a.isEntry).map((a) => a.fileName);
  while (pendientes.length > 0) {
    const nombre = pendientes.pop()!;
    if (iniciales.has(nombre)) continue;
    const archivo = porNombre.get(nombre);
    if (!archivo || archivo.type !== 'chunk') continue;
    iniciales.add(nombre);
    pendientes.push(...(archivo.imports ?? []));
  }

  const cssInicial = new Set<string>();
  for (const nombre of iniciales) {
    for (const css of porNombre.get(nombre)?.viteMetadata?.importedCss ?? []) cssInicial.add(css);
  }

  const diferidos = archivos.filter((a) => a.type === 'chunk' && !iniciales.has(a.fileName));
  const html = porNombre.get('index.html');

  return {
    version,
    generadoEn: ahora.toISOString(),
    jsInicial: sumar([...iniciales].map((n) => pesar(porNombre.get(n)!))),
    cssInicial: sumar([...cssInicial].filter((n) => porNombre.has(n)).map((n) => pesar(porNombre.get(n)!))),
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
    const peso = calcularPesoInicial(bundle as unknown as Record<string, ArchivoDelBundle>, version);
    this.emitFile({ type: 'asset', fileName: ARCHIVO_PESO_INICIAL, source: `${JSON.stringify(peso, null, 2)}\n` });
    const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
    this.info(`JS inicial: ${kb(peso.jsInicial.brotli)} brotli (${kb(peso.jsInicial.bytes)} sin comprimir, ${peso.jsInicial.archivos.length} archivos)`);
  },
});
