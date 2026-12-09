import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './features/lukapp/styles/premium-glass.css'
import { BarreraErrores } from './components/BarreraErrores'
import { RaizAplicacion } from './RaizAplicacion'
import { iniciarInstalacionPwa } from './features/lukapp/data/instalacionPwa'
import { registrarServiceWorker } from './features/lukapp/data/registrarSW'
import { debeRegistrar, rechazoAnalitica } from './lib/visita'
import { instalarCapturaErroresGlobales } from './lib/registroEventos'

// Se registra antes de que React decida qué ruta mostrar. Chromium puede
// anunciar una PWA instalable antes de que alguien llegue al área privada.
instalarCapturaErroresGlobales()
iniciarInstalacionPwa()
registrarServiceWorker()

// El medidor va en su propio archivo y se pide sin esperar: así no engorda el
// JS inicial que él mismo reporta, y llega a tiempo para cargas que se
// abandonan antes del evento load, que suelen ser las más lentas.
if (debeRegistrar(navigator.doNotTrack, import.meta.env.PROD) && !rechazoAnalitica()) {
  void import('./lib/medirRendimiento')
    .then(({ medirRendimiento }) => medirRendimiento())
    .catch(() => undefined)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BarreraErrores>
      <RaizAplicacion />
    </BarreraErrores>
  </StrictMode>,
)
