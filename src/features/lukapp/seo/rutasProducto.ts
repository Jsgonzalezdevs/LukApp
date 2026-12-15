/**
 * Las rutas de las páginas de producto (seo/paginasProducto.ts). Viven aparte
 * para que el enrutador de la app las conozca sin cargar todo el contenido del
 * blog en el arranque; una prueba exige que coincidan con las páginas, con
 * vercel.json y con server.ts.
 */
export const RUTAS_PRODUCTO: readonly string[] = ['/precios', '/funciones', '/comparar-apps-de-finanzas'];
