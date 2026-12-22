import { RUTAS_PRODUCTO } from '../features/lukapp/seo/rutasProducto';

/** Lo que se monta al abrir una dirección de LukApp. */
export type PantallaInicial = 'portada' | 'contenido' | 'legal' | 'eliminar-datos' | 'app';

export interface ContextoArranque {
  /** El dominio corto (mi.lukapp.app) abre siempre la app, también en `/`. */
  dominioApp: boolean;
  /** Abierta desde la pantalla de inicio: su `/` es la app y no la portada. */
  instalada: boolean;
}

/**
 * Decide qué se abre según la dirección. Vive aparte y sin React para que el
 * arranque sepa qué descargar antes de haber descargado nada.
 */
export const pantallaInicial = (ruta: string, { dominioApp, instalada }: ContextoArranque): PantallaInicial => {
  const limpia = ruta.replace(/\/+$/, '') || '/';
  if (limpia === '/blog' || limpia.startsWith('/blog/') || RUTAS_PRODUCTO.includes(limpia)) return 'contenido';
  if (limpia === '/eliminar-datos') return 'eliminar-datos';
  if (limpia === '/legal' || limpia === '/terminos') return 'legal';
  if (!dominioApp && !instalada && (limpia === '/' || limpia === '/finanzas')) return 'portada';
  return 'app';
};

/**
 * Si este navegador guarda una sesión de Supabase. No dice si sigue vigente:
 * solo sirve para adivinar qué descargar primero, el panel o el acceso.
 */
export const haySesionGuardada = (): boolean => {
  try {
    return Object.keys(localStorage).some((clave) => /^sb-.+-auth-token$/.test(clave));
  } catch {
    // Safari en privado puede negar el almacenamiento: entonces no hay sesión.
    return false;
  }
};
