import { iniciarInstalacionPwa } from './features/lukapp/data/instalacionPwa'
import { registrarServiceWorker } from './features/lukapp/data/registrarSW'
import { esDominioAppPrincipal } from './features/lukapp/lib/dominios'
import { debeRegistrar, rechazoAnalitica } from './lib/visita'
import { esPwaInstalada } from './lib/pwaInstalada'
import { instalarCapturaErroresGlobales, reportarError } from './lib/registroEventos'
import { avisarFalloDeArranque } from './arranque/falloDeArranque'
import { pantallaInicial } from './arranque/pantallaInicial'

/* Este archivo es lo único que toda página de LukApp descarga siempre, así que
   no importa React ni nada pesado. Lo demás llega con `montar`, y solo si la
   página lo necesita. */

// Se registra antes de que React decida qué ruta mostrar. Chromium puede
// anunciar una PWA instalable antes de que alguien llegue al área privada.
instalarCapturaErroresGlobales()
iniciarInstalacionPwa()

// El medidor va en su propio archivo y se pide sin esperar: así no engorda el
// JS inicial que él mismo reporta, y llega a tiempo para cargas que se
// abandonan antes del evento load, que suelen ser las más lentas.
if (debeRegistrar(navigator.doNotTrack, import.meta.env.PROD) && !rechazoAnalitica()) {
  void import('./lib/medirRendimiento')
    .then(({ medirRendimiento }) => medirRendimiento())
    .catch(() => undefined)
}

const pantalla = pantallaInicial(window.location.pathname, {
  dominioApp: esDominioAppPrincipal(),
  instalada: esPwaInstalada(),
})

// Deja la app lista para abrir sin conexión. Solo al usarla: guardar su código
// en el celular de quien vino a leer una guía sería gastarle datos por nada.
if (pantalla === 'app') registrarServiceWorker()

/* El blog y las páginas de producto salen del build con todo su texto y sus
   metadatos (scripts/seo/paginasSeo.ts), y no tienen nada que tocar. Montar
   React encima era bajar 150 KB para volver a pintar lo que ya se leía. En
   desarrollo no hay HTML generado y sí se monta. */
const yaEstaCompleta = pantalla === 'contenido' && document.body.classList.contains('pagina-seo')

if (!yaEstaCompleta) {
  void import('./arranque/montar')
    .then(({ montar }) => montar(pantalla))
    .catch((error: unknown) => {
      reportarError(error, 'No arrancó')
      avisarFalloDeArranque()
    })
}
