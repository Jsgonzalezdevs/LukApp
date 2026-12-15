/**
 * El contenido público de lukapp.app que los buscadores deben poder leer sin
 * ejecutar JavaScript: los artículos del blog, sus metadatos, el sitemap y
 * llms.txt.
 *
 * Es TypeScript puro, sin React ni DOM, porque lo usan dos lados:
 *  - scripts/seo/paginasSeo.ts, al compilar, para escribir un HTML propio por
 *    cada ruta del blog (título, canonical, datos estructurados y el texto);
 *  - SeoContenido.tsx, en el navegador, que pinta exactamente el mismo marcado.
 * Así el HTML que lee Google y lo que ve la persona no pueden separarse.
 */

import { ARTICULOS_LARGOS } from './articulosLargos.ts';
import { ARTICULOS_AHORRO } from './articulosAhorro.ts';
import { PAGINAS_PRODUCTO } from './paginasProducto.ts';

export interface SeccionSeo {
  titulo: string;
  /** Uno o varios párrafos separados por una línea en blanco. */
  texto: string;
  /** Una lista opcional después del texto. */
  lista?: readonly string[];
}

export interface ArticuloSeo {
  slug: string;
  titulo: string;
  descripcion: string;
  resumen: string;
  secciones: readonly SeccionSeo[];
  faq: readonly { pregunta: string; respuesta: string }[];
  /** Última revisión del texto (AAAA-MM-DD); por defecto FECHA_ARTICULOS. */
  fecha?: string;
  /** Slugs o rutas que se recomiendan al final; por defecto los primeros artículos. */
  relacionados?: readonly string[];
  /**
   * Solo las páginas de producto (/precios, /funciones…): su ruta pública en la
   * raíz del sitio. Los artículos viven en /blog/<slug>.
   */
  ruta?: string;
  /** El antetítulo; por defecto «Finanzas personales · Colombia». */
  etiqueta?: string;
}

export const URL_BASE = 'https://lukapp.app';
export const RUTA_BLOG = '/blog';
export const URL_GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=lukApp.App';
export const URL_INSTAGRAM = 'https://www.instagram.com/lukapp.app/';
/** Fecha de publicación y última revisión del texto de los artículos. */
export const FECHA_ARTICULOS = '2026-09-06';

const ARTICULOS_BASE: readonly ArticuloSeo[] = [
  { slug: 'presupuesto-mensual-colombia', titulo: 'Cómo hacer un presupuesto mensual en Colombia', descripcion: 'Aprende a organizar tus ingresos, gastos fijos, gastos variables y metas de ahorro con un presupuesto mensual práctico.', resumen: 'Un presupuesto mensual te permite saber cuánto dinero entra, cuánto sale y qué puedes reservar para tus metas. No necesitas una hoja de cálculo complicada: necesitas un método que puedas revisar cada semana.', secciones: [
    { titulo: '1. Calcula tus ingresos reales', texto: 'Anota el dinero que recibes después de descuentos: salario, honorarios, ventas y otros ingresos. Si varían, usa un promedio conservador de los últimos tres meses.' },
    { titulo: '2. Separa gastos fijos y variables', texto: 'Arriendo, servicios, deudas y suscripciones son gastos fijos. Mercado, transporte, comidas fuera y entretenimiento suelen variar. Separarlos muestra dónde tienes margen para ajustar.' },
    { titulo: '3. Define límites y revisa el avance', texto: 'Asigna un límite a cada categoría y revisa tus movimientos durante el mes. Registrar cada gasto por voz en LukApp hace que el presupuesto se mantenga actualizado sin esfuerzo.' },
  ], faq: [{ pregunta: '¿Cuánto debería ahorrar al mes?', respuesta: 'Empieza con una cantidad sostenible, aunque sea pequeña, y aumenta el porcentaje cuando conozcas mejor tus gastos.' }, { pregunta: '¿Es necesario registrar todos los gastos?', respuesta: 'Sí, especialmente los pequeños: juntos pueden representar una parte importante del presupuesto.' }] },
  { slug: 'calcular-4x1000', titulo: 'Cómo calcular el 4x1000 en Colombia', descripcion: 'Qué es el 4x1000, cómo se calcula y cómo llevar un registro claro de tus movimientos financieros en Colombia.', resumen: 'El 4x1000 es un gravamen de cuatro pesos por cada mil pesos de una transacción financiera gravada. Entenderlo ayuda a revisar tus extractos y conocer el costo real de mover tu dinero.', secciones: [
    { titulo: 'La fórmula del 4x1000', texto: 'Para estimarlo, multiplica el valor de la operación por 0,004. Por ejemplo, una transacción de $1.000.000 equivale a aproximadamente $4.000 de gravamen, cuando aplica.' },
    { titulo: 'Revisa tus extractos', texto: 'El cobro puede aparecer con nombres como GMF o 4x1000. Llevar tus movimientos organizados por cuenta y fecha facilita comparar el cobro con la transacción.' },
    { titulo: 'Planea tus movimientos', texto: 'LukApp te ayuda a registrar gastos e ingresos y a consultar el total de tus movimientos. Recuerda que las exenciones y condiciones dependen de la normativa y de tu situación bancaria.' },
  ], faq: [{ pregunta: '¿El 4x1000 siempre se cobra?', respuesta: 'No necesariamente. Existen operaciones y condiciones especiales; confirma tu caso con tu entidad financiera o un profesional tributario.' }, { pregunta: '¿LukApp cobra el 4x1000?', respuesta: 'No. LukApp solo ofrece una herramienta informativa para registrar y entender tus movimientos.' }] },
  { slug: 'controlar-gastos-personales', titulo: 'Cómo controlar los gastos personales', descripcion: 'Método sencillo para registrar, categorizar y reducir gastos personales sin dejar de disfrutar tu dinero.', resumen: 'Controlar gastos no significa dejar de gastar: significa decidir con anticipación qué merece tu dinero. El primer paso es convertir cada compra en información útil.', secciones: [
    { titulo: 'Registra en el momento', texto: 'Anotar una compra al final del día suele hacer que se olviden los gastos pequeños. Con el registro por voz puedes decir qué compraste, cuánto costó y cuándo ocurrió.' },
    { titulo: 'Usa categorías consistentes', texto: 'Comida, transporte, vivienda, salud, ocio y deudas son un buen comienzo. Mantener pocas categorías claras hace que los reportes sean más útiles.' },
    { titulo: 'Busca patrones, no culpas', texto: 'Revisa tus gastos al cierre de cada semana. Identifica suscripciones, compras repetidas o categorías que superan tu límite y decide un cambio concreto para el siguiente periodo.' },
  ], faq: [{ pregunta: '¿Cómo empiezo si nunca he llevado mis gastos?', respuesta: 'Registra durante siete días sin intentar cambiar nada. Después tendrás una primera fotografía real de tus hábitos.' }] },
  { slug: 'mejores-apps-finanzas-personales', titulo: 'Mejores apps de finanzas personales en Colombia', descripcion: 'Qué debes buscar en una app de finanzas personales: privacidad, registro rápido, presupuestos, reportes y adaptación a Colombia.', resumen: 'La mejor app de finanzas personales es la que puedes usar de forma constante y te ayuda a tomar decisiones. Antes de elegir, revisa cómo registra tus datos, qué funciones necesitas y si se adapta a pesos colombianos.', secciones: [
    { titulo: 'Funciones que realmente importan', texto: 'Busca registro de ingresos y gastos, categorías, presupuestos, metas de ahorro, reportes y exportación. El registro por voz puede ser decisivo si abandonas otras apps por lo demorado de escribir.' },
    { titulo: 'Privacidad y control de datos', texto: 'Lee si la aplicación se conecta al banco, qué información almacena y cómo puedes eliminarla. LukApp no se conecta directamente a tu banco: tú decides qué registrar o qué extracto importar.' },
    { titulo: 'Una opción hecha para Colombia', texto: 'Una herramienta local debe manejar pesos colombianos, referencias a bancos del país y cálculos como el 4x1000. También debe funcionar bien desde el celular.' },
  ], faq: [{ pregunta: '¿LukApp tiene un plan gratuito?', respuesta: 'Puedes crear una cuenta y comenzar a organizar tus finanzas personales sin tarjeta.' }] },
  { slug: 'importar-extractos-bancarios', titulo: 'Cómo importar extractos bancarios PDF', descripcion: 'Pasos para organizar tus movimientos a partir de un extracto bancario PDF y revisar tus finanzas con más claridad.', resumen: 'Los extractos bancarios contienen información valiosa sobre tus hábitos. Importarlos evita digitar cada movimiento y te permite analizar un periodo completo.', secciones: [
    { titulo: 'Descarga el extracto oficial', texto: 'Entra al canal digital de tu banco, selecciona la cuenta y el periodo, y descarga el documento PDF original. Evita compartirlo públicamente: contiene información sensible.' },
    { titulo: 'Revisa antes de importar', texto: 'Confirma que el periodo y la cuenta sean correctos. Después de importar, compara algunos movimientos y corrige categorías o descripciones que necesiten contexto.' },
    { titulo: 'Convierte datos en decisiones', texto: 'Con los movimientos organizados puedes ver gastos por categoría, ingresos, pagos repetidos y oportunidades de ahorro. LukApp está diseñada para trabajar con extractos de bancos colombianos.' },
  ], faq: [{ pregunta: '¿LukApp se conecta a mi banco?', respuesta: 'No. La importación parte del PDF que tú eliges cargar y LukApp no accede directamente a tu cuenta bancaria.' }] },
  { slug: 'como-ahorrar-dinero-colombia', titulo: 'Cómo ahorrar dinero en Colombia', descripcion: 'Estrategias realistas para ahorrar dinero en Colombia, reducir fugas y avanzar hacia una meta financiera.', resumen: 'Ahorrar funciona mejor cuando tiene un propósito, una fecha y un monto. Comienza con un diagnóstico de tus gastos y automatiza la decisión de separar dinero.', secciones: [
    { titulo: 'Encuentra tus fugas de dinero', texto: 'Revisa domicilios, suscripciones, compras impulsivas y comisiones. No tienes que eliminar todo: identifica una o dos fugas que puedas reducir sin afectar tus necesidades.' },
    { titulo: 'Crea una meta concreta', texto: '“Ahorrar más” es difícil de medir. Define para qué ahorras, cuánto necesitas y para qué fecha. Divide el total entre los meses disponibles y revisa el progreso.' },
    { titulo: 'Separa el ahorro primero', texto: 'Cuando recibas ingresos, aparta la cantidad definida antes de repartir el resto. Las cajitas y metas de LukApp ayudan a visualizar el avance y mantener la motivación.' },
  ], faq: [{ pregunta: '¿Se puede ahorrar con ingresos variables?', respuesta: 'Sí. Define un mínimo fijo y agrega una proporción de cada ingreso extraordinario.' }] },
];

export { PLANES_PUBLICOS } from './planes.ts';

/**
 * Las preguntas frecuentes de la portada. Se muestran en la portada (React),
 * en el HTML estático de index.html y en su FAQPage: una prueba exige que los
 * tres digan exactamente lo mismo. Solo afirman lo que la app hace hoy.
 */
export const PREGUNTAS_PORTADA: readonly { pregunta: string; respuesta: string }[] = [
  { pregunta: '¿Qué es LukApp?', respuesta: 'LukApp es una app de finanzas personales hecha para Colombia. Registras gastos e ingresos por voz, texto o foto; organizas presupuestos, metas, tarjetas y deudas; consultas a un asesor con IA y llevas finanzas compartidas en pareja o en familia.' },
  { pregunta: '¿LukApp es gratis?', respuesta: 'Sí. El plan Gratis es para siempre e incluye registro manual, por texto y por foto sin límite, 60 registros por voz y 5 consultas al asesor con IA al mes, 1 extracto PDF al mes y un espacio compartido de hasta 4 personas.' },
  { pregunta: '¿Cuánto cuesta LukApp Premium?', respuesta: 'Premium cuesta $9.900 COP al mes o $79.900 COP al año. Suma espacios compartidos ilimitados, 300 registros por voz, 60 consultas al asesor con IA y 12 extractos PDF al mes, además de recomendaciones mensuales con IA. Se paga con Wompi y no se renueva solo.' },
  { pregunta: '¿Puedo registrar gastos por voz?', respuesta: 'Sí. Dices algo como «almuerzo de 45 mil con la tarjeta» y LukApp identifica el monto, la categoría y la cuenta del movimiento. Siempre puedes revisarlo antes de guardarlo.' },
  { pregunta: '¿Puedo llevar las finanzas en pareja o con mi familia?', respuesta: 'Sí. Creas un espacio compartido e invitas a tu pareja, tu familia o tus roomies, cada uno con su cuenta. Anotan juntos los gastos comunes, ven quién pagó y quién le debe a quién, y cada persona puede pasar su parte a sus finanzas personales.' },
  { pregunta: '¿Qué hace el asesor con IA?', respuesta: 'Luki, el asesor de LukApp, responde preguntas en español sobre tus propias finanzas: cuánto puedes gastar hoy, cómo vas con tus deudas o en qué se te está yendo la plata.' },
  { pregunta: '¿LukApp se conecta a mi banco?', respuesta: 'No. LukApp no se conecta directamente a tu banco ni te pide sus claves. Tú registras tus movimientos o importas el extracto PDF que eliges cargar.' },
  { pregunta: '¿Necesito una cuenta?', respuesta: 'Sí. Creas una cuenta gratis para proteger tu información y sincronizarla entre tus dispositivos. La app también funciona sin conexión.' },
  { pregunta: '¿Puedo usar LukApp en el celular?', respuesta: 'Sí. En Android la descargas desde Google Play. En iPhone, por ahora, la usas desde el navegador y puedes instalarla en tu pantalla de inicio como una app.' },
];

export const TITULO_BLOG = 'Blog de finanzas personales en Colombia | LukApp';
export const DESCRIPCION_BLOG = 'Consejos prácticos para controlar gastos, ahorrar y organizar tus finanzas personales en Colombia.';

const escapar = (texto: string): string =>
  texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Los artículos del blog: los largos primero (son los que apuntan a las
 * búsquedas más disputadas) y después las guías cortas.
 */
export const ARTICULOS_SEO: readonly ArticuloSeo[] = [...ARTICULOS_AHORRO, ...ARTICULOS_LARGOS, ...ARTICULOS_BASE];

export const rutaArticulo = (articulo: ArticuloSeo): string => articulo.ruta ?? `${RUTA_BLOG}/${articulo.slug}`;
export const fechaDe = (articulo: ArticuloSeo): string => articulo.fecha ?? FECHA_ARTICULOS;
/** La revisión más reciente del blog: la fecha del artículo más nuevo. */
export const fechaBlog = (): string => ARTICULOS_SEO.map(fechaDe).sort().at(-1) ?? FECHA_ARTICULOS;

/** La ruta pública sin barra final ni `.html`: /blog/x.html y /blog/x/ son /blog/x. */
export const normalizarRuta = (ruta: string): string =>
  ruta.replace(/\.html$/, '').replace(/\/+$/, '') || '/';

export const buscarArticulo = (ruta: string): ArticuloSeo | undefined =>
  [...ARTICULOS_SEO, ...PAGINAS_PRODUCTO].find((articulo) => rutaArticulo(articulo) === ruta);

export { PAGINAS_PRODUCTO };

const parrafos = (texto: string): string =>
  texto.split(/\n\s*\n/).map((p) => `<p>${escapar(p.trim())}</p>`).join('');

const seccionHtml = (s: SeccionSeo): string =>
  `<section><h2>${escapar(s.titulo)}</h2>${parrafos(s.texto)}${s.lista ? `<ul>${s.lista.map((l) => `<li>${escapar(l)}</li>`).join('')}</ul>` : ''}</section>`;

const relacionadosDe = (articulo: ArticuloSeo): ArticuloSeo[] => {
  const todos = [...PAGINAS_PRODUCTO, ...ARTICULOS_SEO].filter((a) => a !== articulo);
  const elegidos = (articulo.relacionados ?? [])
    .map((clave) => todos.find((a) => a.slug === clave || rutaArticulo(a) === clave))
    .filter((a): a is ArticuloSeo => Boolean(a));
  for (const a of ARTICULOS_SEO) {
    if (elegidos.length >= 3) break;
    if (a !== articulo && !elegidos.includes(a)) elegidos.push(a);
  }
  return elegidos;
};

/**
 * El interior de `<main class="seo-pagina">` del blog o de un artículo. Es el
 * mismo texto que se escribe en el HTML estático y que React vuelve a pintar.
 */
export const interiorBlogHtml = (articulo?: ArticuloSeo): string => {
  const migas = articulo?.ruta
    ? `<nav aria-label="Migas de pan"><a href="/">LukApp</a> / ${escapar(articulo.titulo)}</nav>`
    : `<nav aria-label="Migas de pan"><a href="/">LukApp</a> / <a href="${RUTA_BLOG}">Blog</a>${articulo ? ` / ${escapar(articulo.titulo)}` : ''}</nav>`;
  if (!articulo) {
    const lista = ARTICULOS_SEO.map((a) => `<article><p class="seo-etiqueta">Guía práctica</p><h2><a href="${rutaArticulo(a)}">${escapar(a.titulo)}</a></h2><p>${escapar(a.descripcion)}</p><a href="${rutaArticulo(a)}">Leer la guía</a></article>`).join('');
    const producto = PAGINAS_PRODUCTO.map((a) => `<a href="${rutaArticulo(a)}">${escapar(a.titulo)}</a>`).join('');
    return `${migas}<h1>Blog de finanzas personales en Colombia</h1><p class="seo-resumen">Guías claras para controlar gastos, crear presupuestos, ahorrar y entender tus movimientos financieros.</p><section class="seo-lista">${lista}</section><nav aria-label="Conoce LukApp"><h2>Conoce LukApp</h2>${producto}</nav>`;
  }
  const secciones = articulo.secciones.map(seccionHtml).join('');
  const faq = articulo.faq.map((f) => `<div><h3>${escapar(f.pregunta)}</h3><p>${escapar(f.respuesta)}</p></div>`).join('');
  const mas = relacionadosDe(articulo).map((a) => `<a href="${rutaArticulo(a)}">${escapar(a.titulo)}</a>`).join('');
  return `${migas}<article><p class="seo-etiqueta">${escapar(articulo.etiqueta ?? 'Finanzas personales · Colombia')}</p><h1>${escapar(articulo.titulo)}</h1><p class="seo-resumen">${escapar(articulo.resumen)}</p>${secciones}<section><h2>Preguntas frecuentes</h2>${faq}</section><nav aria-label="Más guías"><h2>${articulo.ruta ? 'Sigue conociendo LukApp' : 'Continúa aprendiendo'}</h2>${mas}</nav><a class="seo-cta" href="/registro">Crear cuenta gratis en LukApp</a></article>`;
};

/** Los datos estructurados de la página del blog o de un artículo. */
export const datosEstructurados = (articulo?: ArticuloSeo): Record<string, unknown> => {
  const sitio = { '@type': 'WebSite', '@id': `${URL_BASE}/#website` };
  if (!articulo) {
    return { '@context': 'https://schema.org', '@type': 'CollectionPage', name: TITULO_BLOG, description: DESCRIPCION_BLOG, url: `${URL_BASE}${RUTA_BLOG}`, inLanguage: 'es-CO', isPartOf: sitio };
  }
  const url = `${URL_BASE}${rutaArticulo(articulo)}`;
  const organizacion = { '@type': 'Organization', '@id': `${URL_BASE}/#organization`, name: 'LukApp', url: `${URL_BASE}/` };
  const principal = articulo.ruta
    ? { '@type': 'WebPage', name: articulo.titulo, description: articulo.descripcion, url, inLanguage: 'es-CO', dateModified: fechaDe(articulo), isPartOf: sitio, about: { '@id': `${URL_BASE}/#app` } }
    : { '@type': 'Article', headline: articulo.titulo, description: articulo.descripcion, author: organizacion, publisher: organizacion, mainEntityOfPage: url, url, inLanguage: 'es-CO', datePublished: articulo.fecha && articulo.fecha !== FECHA_ARTICULOS ? articulo.fecha : FECHA_ARTICULOS, dateModified: fechaDe(articulo), image: `${URL_BASE}/lukapp-og.png`, isPartOf: sitio };
  const migas = articulo.ruta
    ? [{ name: 'Inicio', item: `${URL_BASE}/` }, { name: articulo.titulo, item: url }]
    : [{ name: 'Inicio', item: `${URL_BASE}/` }, { name: 'Blog', item: `${URL_BASE}${RUTA_BLOG}` }, { name: articulo.titulo, item: url }];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      principal,
      { '@type': 'BreadcrumbList', itemListElement: migas.map((m, i) => ({ '@type': 'ListItem', position: i + 1, ...m })) },
      { '@type': 'FAQPage', mainEntity: articulo.faq.map((f) => ({ '@type': 'Question', name: f.pregunta, acceptedAnswer: { '@type': 'Answer', text: f.respuesta } })) },
    ],
  };
};

export interface PaginaSeo {
  ruta: string;
  titulo: string;
  descripcion: string;
  interiorHtml: string;
  datos: Record<string, unknown>;
  /** og:type; por defecto article. */
  tipoOg?: 'article' | 'website';
  /** Si el <body> lleva la clase del blog (fondo claro de pagina-seo). Por defecto sí. */
  cuerpoSeo?: boolean;
}

/** Cada ruta del blog y de producto que se escribe como HTML propio al compilar. */
export const paginasBlog = (): PaginaSeo[] => [
  { ruta: RUTA_BLOG, titulo: TITULO_BLOG, descripcion: DESCRIPCION_BLOG, interiorHtml: interiorBlogHtml(), datos: datosEstructurados() },
  ...ARTICULOS_SEO.map((articulo) => ({
    ruta: rutaArticulo(articulo),
    titulo: `${articulo.titulo} | LukApp`,
    descripcion: articulo.descripcion,
    interiorHtml: interiorBlogHtml(articulo),
    datos: datosEstructurados(articulo),
  })),
  ...PAGINAS_PRODUCTO.map((pagina) => ({
    ruta: rutaArticulo(pagina),
    titulo: `${pagina.titulo} | LukApp`,
    descripcion: pagina.descripcion,
    interiorHtml: interiorBlogHtml(pagina),
    datos: datosEstructurados(pagina),
    tipoOg: 'website' as const,
  })),
];

const paginaWeb = (ruta: string, nombre: string, descripcion: string): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: nombre,
  description: descripcion,
  url: `${URL_BASE}${ruta}`,
  inLanguage: 'es-CO',
  isPartOf: { '@type': 'WebSite', '@id': `${URL_BASE}/#website` },
});

/**
 * Las páginas legales también se escriben como HTML propio: antes devolvían la
 * portada. Llevan su título, canonical y el encabezado que pinta React
 * (LegalLukApp y SolicitudEliminacionDatos), que reemplaza el contenido al
 * montar; los términos completos siguen llegando de la API.
 */
export const paginasLegales = (): PaginaSeo[] => {
  const legal = {
    titulo: 'Términos, privacidad y uso de datos | LukApp',
    descripcion: 'Términos y condiciones, política de privacidad y uso de datos de LukApp, la app de finanzas personales para Colombia.',
  };
  const eliminar = {
    titulo: 'Solicita eliminar tus datos | LukApp',
    descripcion: 'Pide que eliminemos una parte o todos tus datos de LukApp sin borrar tu cuenta. No necesitas iniciar sesión.',
  };
  return [
    {
      ruta: '/legal', ...legal, tipoOg: 'website', cuerpoSeo: false,
      interiorHtml: '<h1>Términos, privacidad y uso de datos</h1><p class="seo-resumen">Estas son las reglas claras para usar LukApp y entender qué información se guarda, cuándo se usa, como se usa y sobre el ejercicio de tus derechos como usuario.</p>',
      datos: paginaWeb('/legal', legal.titulo, legal.descripcion),
    },
    {
      ruta: '/eliminar-datos', ...eliminar, tipoOg: 'website', cuerpoSeo: false,
      interiorHtml: '<h1>Solicita eliminar tus datos</h1><p class="seo-resumen">Puedes pedir que eliminemos una parte o todos tus datos de LukApp sin borrar tu cuenta. Esta página es pública: no necesitas iniciar sesión para usarla.</p>',
      datos: paginaWeb('/eliminar-datos', eliminar.titulo, eliminar.descripcion),
    },
  ];
};

/**
 * El sitemap. La portada toma la fecha de la compilación; el blog y los
 * artículos, la de su última revisión, para no anunciar cambios que no hubo.
 */
export const sitemapXml = (fechaPortada: string): string => {
  const entradas: { ruta: string; fecha: string; prioridad: string; frecuencia?: string }[] = [
    { ruta: '/', fecha: fechaPortada, prioridad: '1.0', frecuencia: 'weekly' },
    ...PAGINAS_PRODUCTO.map((a) => ({ ruta: rutaArticulo(a), fecha: fechaDe(a), prioridad: '0.9', frecuencia: 'monthly' })),
    { ruta: RUTA_BLOG, fecha: fechaBlog(), prioridad: '0.9', frecuencia: 'weekly' },
    ...ARTICULOS_SEO.map((a) => ({ ruta: rutaArticulo(a), fecha: fechaDe(a), prioridad: '0.8' })),
    { ruta: '/legal', fecha: '2026-11-06', prioridad: '0.4', frecuencia: 'monthly' },
    { ruta: '/eliminar-datos', fecha: '2026-11-06', prioridad: '0.5', frecuencia: 'monthly' },
  ];
  const urls = entradas.map((e) => `  <url><loc>${URL_BASE}${e.ruta === '/' ? '/' : e.ruta}</loc><lastmod>${e.fecha}</lastmod>${e.frecuencia ? `<changefreq>${e.frecuencia}</changefreq>` : ''}<priority>${e.prioridad}</priority></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
};

/**
 * llms.txt: la descripción oficial de LukApp para asistentes de IA y
 * buscadores que resumen productos. Solo afirma lo que la app hace hoy; los
 * cupos son los de docs/FREEMIUM_Y_PAGOS.md y el superadmin puede cambiarlos.
 */
export const llmsTxt = (): string => `# LukApp

> LukApp es una app de finanzas personales hecha para Colombia. Registra gastos e ingresos por voz, texto o foto, organiza presupuestos, metas, tarjetas y deudas, importa extractos bancarios en PDF, tiene un asesor con inteligencia artificial y permite llevar finanzas compartidas en pareja o en grupo. Tiene plan gratis para siempre y un plan Premium.

## Datos clave

- Sitio: ${URL_BASE}/
- Plataformas: app nativa para Android en Google Play (${URL_GOOGLE_PLAY}) y app web en ${URL_BASE}, que funciona en cualquier celular o computador y se puede instalar como aplicación web. Por ahora no hay app de iOS en el App Store; en iPhone se usa desde el navegador.
- Moneda y país: pesos colombianos (COP), pensada para bancos y realidades de Colombia, como el 4x1000.
- Cuenta: se usa con una cuenta de LukApp, que protege y sincroniza la información entre dispositivos. También funciona sin conexión.
- Bancos: LukApp no se conecta directamente a ninguna cuenta bancaria ni pide claves del banco. Los movimientos se registran o se importan desde el extracto PDF que la persona elige cargar.
- Nombre: LukApp (lukapp.app) es un producto independiente; no está relacionado con otros servicios de nombre parecido.

## Funciones

- Registro por voz: dices «almuerzo de 45 mil con la tarjeta» y LukApp identifica el monto, la categoría y la cuenta.
- Registro por texto y por foto del recibo (OCR), además del registro manual.
- Asesor con IA (Luki): responde preguntas sobre tus propias finanzas, como cuánto puedes gastar hoy o cómo vas con tus deudas.
- Finanzas compartidas: espacios para llevar gastos en pareja, con la familia o con roomies.
- Importación de extractos bancarios en PDF de bancos colombianos.
- Presupuestos por categoría, metas de ahorro, «cajitas» de reserva, tarjetas de crédito con fecha de corte y pago, deudas y pagos recurrentes.
- Dinero disponible por día: cuánto puedes gastar sin afectar tus pagos ni tus reservas.
- Historial, reportes de tendencias y exportación de datos. Modo sin conexión.

## Planes

- Gratis (para siempre): registro manual, por texto y por foto ilimitado; 1 espacio compartido de hasta 4 personas; 60 registros por voz al mes; 5 consultas al asesor IA al mes; 1 extracto PDF al mes.
- Premium: $9.900 COP al mes o $79.900 COP al año. Espacios compartidos e integrantes ilimitados, 300 registros por voz al mes, 60 consultas al asesor IA al mes, 12 extractos PDF al mes, recomendaciones mensuales con IA y Pulso Premium. Se paga con Wompi y no se renueva solo.

## Páginas

${PAGINAS_PRODUCTO.map((a) => `- [${a.titulo}](${URL_BASE}${rutaArticulo(a)}): ${a.descripcion}`).join('\n')}

## Guías

${ARTICULOS_SEO.map((a) => `- [${a.titulo}](${URL_BASE}${rutaArticulo(a)}): ${a.descripcion}`).join('\n')}

## Privacidad

- Eliminar la cuenta y los datos: ${URL_BASE}/eliminar-datos
`;
