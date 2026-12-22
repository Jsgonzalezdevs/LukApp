/**
 * Qué archivos del build hacen falta para abrir una pantalla: el suyo y todo lo
 * que importa de forma estática. Lo que se pide con `import()` queda fuera.
 */

/** Lo mínimo de un archivo del bundle que hace falta aquí; así se prueba sin Vite. */
export interface ArchivoDelBundle {
  type: 'chunk' | 'asset';
  fileName: string;
  code?: string;
  source?: string | Uint8Array;
  isEntry?: boolean;
  facadeModuleId?: string | null;
  moduleIds?: readonly string[];
  imports?: readonly string[];
  viteMetadata?: { importedCss?: ReadonlySet<string> };
}

export type Bundle = Readonly<Record<string, ArchivoDelBundle>>;

export interface ArchivosDeArranque {
  js: string[];
  css: string[];
}

/** El archivo del build donde quedó un módulo de src/. Si no aparece, el build falla. */
export const archivoDeModulo = (bundle: Bundle, modulo: string): string => {
  const chunks = Object.values(bundle).filter((a) => a.type === 'chunk');
  const termina = (id: string | null | undefined) => Boolean(id) && id!.split('?')[0]!.replace(/\\/g, '/').endsWith(`/${modulo}`);
  // El punto de entrada propio manda: un módulo también puede haber quedado
  // dentro de un bloque compartido.
  const chunk = chunks.find((c) => termina(c.facadeModuleId)) ?? chunks.find((c) => c.moduleIds?.some(termina));
  if (!chunk) throw new Error(`No encontré ${modulo} en el build: si se movió o cambió de nombre, actualiza scripts/rendimiento/arranque.ts.`);
  return chunk.fileName;
};

export const entradasDe = (bundle: Bundle): string[] =>
  Object.values(bundle).filter((a) => a.type === 'chunk' && a.isEntry).map((a) => a.fileName);

/** Recorre las importaciones estáticas desde las semillas, sin repetir archivos. */
export const archivosPara = (bundle: Bundle, semillas: readonly string[]): ArchivosDeArranque => {
  const porNombre = new Map(Object.values(bundle).map((a) => [a.fileName, a]));
  const js = new Set<string>();
  const css = new Set<string>();
  const pendientes = [...semillas].reverse();
  while (pendientes.length > 0) {
    const nombre = pendientes.pop()!;
    const archivo = porNombre.get(nombre);
    if (js.has(nombre) || !archivo || archivo.type !== 'chunk') continue;
    js.add(nombre);
    for (const hoja of archivo.viteMetadata?.importedCss ?? []) css.add(hoja);
    pendientes.push(...(archivo.imports ?? []));
  }
  return { js: [...js], css: [...css] };
};
