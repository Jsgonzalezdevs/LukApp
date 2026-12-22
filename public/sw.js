/*
 * Service worker for LukApp standalone.
 */

// Debe avanzar junto con la versión de la app. Al hacerlo, activate elimina
// recursos de lanzamientos anteriores en vez de dejar una PWA instalada con
// cachés viejos acumulados.
const VERSION = 'v12.15.1';
const SHELL = `lukapp-shell-${VERSION}`;
const ASSETS = `lukapp-assets-${VERSION}`;

/** La página que abre cualquier ruta de la app: vercel.json entrega app.html en los tres dominios. */
const SHELL_URL = '/app';

/**
 * Con mala señal la red no falla: se queda pensando. Pasado este tiempo se abre
 * la copia guardada en vez de dejar la pantalla en blanco.
 */
const ESPERA_RED_MS = 4000;

/**
 * Las rutas de la app. Sin conexión, cualquiera de ellas abre la app guardada;
 * si falta una, recargarla sin internet muestra un texto plano en vez de LukApp.
 * pwa.test.ts las compara con las que vercel.json entrega a la app.
 */
const RUTAS_APP = [
  '/', '/app', '/entrar', '/registro', '/dinero', '/mes', '/asesor', '/calendario',
  '/premium', '/ajustes', '/superadmin', '/estadisticas', '/ecosistema',
];

const respuestaSinConexion = () =>
  new Response('Sin conexión. Vuelve a intentarlo cuando recuperes internet.', {
    status: 503,
    statusText: 'Sin conexión',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });

const esRutaDeLaApp = (url) =>
  RUTAS_APP.some((r) => url.pathname === r || url.pathname.startsWith(`${r}/`));

/**
 * Requests that must ALWAYS hit the network and must never be stored.
 */
const NUNCA_CACHEAR = (url) =>
  url.pathname.startsWith('/api/') ||
  url.hostname.endsWith('.supabase.co') ||
  url.pathname.includes('/auth/') ||
  url.pathname.endsWith('.webmanifest') ||
  // Los atajos firmados se vuelven a firmar cada año: una copia vieja en caché
  // dejaría instalando un archivo con la firma vencida.
  url.pathname.startsWith('/atajos/');

/** El código y los estilos que nombra la página de la app (su lista #precargas y su entrada). */
const archivosDe = (html) => [...new Set(html.match(/\/assets\/[\w.-]+\.(?:js|css)/g) ?? [])];

/**
 * Deja lista la versión nueva para abrir sin conexión: la página y todo lo que
 * necesita. Antes solo se guardaba la página, y como al activarse se borran los
 * archivos de la versión anterior, la primera apertura sin señal después de una
 * actualización se quedaba en blanco.
 *
 * Si algo no se pudo guardar, la instalación falla a propósito: la versión que
 * ya estaba sigue funcionando completa y el navegador lo intenta otra vez.
 */
const guardarArranque = async () => {
  const respuesta = await fetch(SHELL_URL, { cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`La app respondió ${respuesta.status}`);
  const html = await respuesta.clone().text();
  const recursos = await caches.open(ASSETS);
  await recursos.addAll(archivosDe(html));
  const pagina = await caches.open(SHELL);
  await pagina.put(SHELL_URL, respuesta);
};

self.addEventListener('install', (evento) => {
  evento.waitUntil(guardarArranque());
});

self.addEventListener('push', (evento) => {
  const datos = evento.data?.json?.() ?? {};
  const titulo = typeof datos.titulo === 'string' ? datos.titulo : 'LukApp';
  evento.waitUntil(self.registration.showNotification(titulo, {
    body: typeof datos.mensaje === 'string' ? datos.mensaje : 'Tienes un recordatorio financiero.',
    icon: '/lukapp-icon-192.png',
    badge: '/lukapp-icon-192.png',
    tag: typeof datos.etiqueta === 'string' ? datos.etiqueta : 'lukapp',
    data: { url: typeof datos.url === 'string' ? datos.url : '/app' },
  }));
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = evento.notification.data?.url ?? '/app';
  evento.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientes) => {
    const existente = clientes.find((cliente) => new URL(cliente.url).origin === self.location.origin);
    return existente ? existente.focus() : self.clients.openWindow(destino);
  }));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) =>
        Promise.all(
          claves
            .filter((c) => c.startsWith('lukapp-') && !c.endsWith(VERSION))
            .map((c) => caches.delete(c)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const guardada = (ruta) => caches.match(ruta, { ignoreVary: true });

/**
 * En lukapp.app `/` es la portada y se guarda aparte al visitarla. En
 * mi.lukapp.app `/` es la app, que es como abre la instalada.
 */
const copiaDe = (url) =>
  guardada(url.pathname === '/' && self.location.hostname !== 'mi.lukapp.app' ? '/' : SHELL_URL);

/** Siempre primero la red, para abrir la última versión; la copia guardada cubre lo demás. */
const abrirPagina = async (peticion, url) => {
  const red = fetch(peticion).then(async (respuesta) => {
    if (respuesta.status >= 500) return (await copiaDe(url)) ?? respuesta;
    if (url.pathname === '/' && respuesta.ok && respuesta.type === 'basic') {
      const copia = respuesta.clone();
      void caches.open(SHELL).then((cache) => cache.put('/', copia));
    }
    return respuesta;
  });
  const cansada = new Promise((listo) => { setTimeout(listo, ESPERA_RED_MS); })
    .then(() => copiaDe(url))
    .then((copia) => copia ?? red);
  try {
    return await Promise.race([red, cansada]);
  } catch {
    return (await copiaDe(url)) ?? (await guardada(SHELL_URL)) ?? respuestaSinConexion();
  }
};

const traerArchivo = async (peticion, url) => {
  const enCache = await caches.match(peticion);
  if (enCache) return enCache;
  try {
    let respuesta = await fetch(peticion);
    // Los archivos con hash se guardan un año. Si el navegador recordaba un 404
    // de cuando ese archivo no existía, se pregunta otra vez de verdad.
    if (respuesta.status === 404 && url.pathname.startsWith('/assets/')) {
      respuesta = await fetch(peticion.url, { cache: 'reload' });
    }
    if (respuesta.ok && respuesta.type === 'basic') {
      const copia = respuesta.clone();
      void caches.open(ASSETS).then((cache) => cache.put(peticion, copia));
    }
    return respuesta;
  } catch {
    return respuestaSinConexion();
  }
};

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;

  const url = new URL(peticion.url);
  if (NUNCA_CACHEAR(url)) return;
  if (url.origin !== self.location.origin) return;

  if (peticion.mode === 'navigate') {
    if (!esRutaDeLaApp(url)) return;
    evento.respondWith(abrirPagina(peticion, url));
    return;
  }

  evento.respondWith(traerArchivo(peticion, url));
});
