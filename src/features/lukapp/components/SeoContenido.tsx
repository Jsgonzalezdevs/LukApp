import React, { useEffect } from 'react';
import {
  DESCRIPCION_BLOG,
  TITULO_BLOG,
  URL_BASE,
  buscarArticulo,
  datosEstructurados,
  interiorBlogHtml,
  normalizarRuta,
  type ArticuloSeo,
} from '../seo/contenidoSeo';

/**
 * Pone en el <head> el título, la descripción, el canonical y los datos
 * estructurados de la ruta. En producción el HTML de cada ruta ya los trae
 * (scripts/seo/paginasSeo.ts); esto cubre el desarrollo y cualquier entrada
 * que llegue por la plantilla general.
 */
const MetaSeo: React.FC<{ articulo?: ArticuloSeo }> = ({ articulo }) => {
  useEffect(() => {
    const titulo = articulo ? `${articulo.titulo} | LukApp` : TITULO_BLOG;
    const descripcion = articulo?.descripcion ?? DESCRIPCION_BLOG;
    const ruta = normalizarRuta(window.location.pathname);
    document.title = titulo;
    document.body.classList.add('pagina-seo');
    document.querySelector('meta[name="description"]')?.setAttribute('content', descripcion);
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', `${URL_BASE}${ruta}`);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', `${URL_BASE}${ruta}`);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', titulo);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', descripcion);
    // El HTML generado ya trae los datos estructurados de su ruta: no se duplican.
    if (document.querySelector(`script[data-seo-pagina="${ruta}"]`)) {
      return () => document.body.classList.remove('pagina-seo');
    }
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(datosEstructurados(articulo));
    document.head.appendChild(script);
    return () => {
      script.remove();
      document.body.classList.remove('pagina-seo');
    };
  }, [articulo]);
  return null;
};

export const SeoContenido: React.FC<{ articulo?: ArticuloSeo }> = ({ articulo }) => (
  <>
    <MetaSeo articulo={articulo} />
    {/* El marcado sale de contenidoSeo.ts, el mismo que lee el buscador en el HTML estático. */}
    <main className="seo-pagina" dangerouslySetInnerHTML={{ __html: interiorBlogHtml(articulo) }} />
  </>
);

/** Resuelve la ruta solo cuando el usuario entra al blog, manteniendo el blog fuera del arranque de la app. */
const SeoRuta: React.FC = () => {
  return <SeoContenido articulo={buscarArticulo(normalizarRuta(window.location.pathname))} />;
};

export default SeoRuta;
