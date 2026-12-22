import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import '../features/lukapp/styles/premium-glass.css'
import { BarreraErrores } from '../components/BarreraErrores'
import { RaizAplicacion } from '../RaizAplicacion'
import { haySesionGuardada, type PantallaInicial } from './pantallaInicial'

/** Cada pantalla llega en su propio archivo: quien abre la app no baja la portada, ni al revés. */
const PANTALLAS: Record<PantallaInicial, () => Promise<ComponentType>> = {
  portada: () => import('./PaginaPortada').then(({ PaginaPortada }) => PaginaPortada),
  contenido: () => import('../features/lukapp/components/SeoContenido').then(({ default: SeoRuta }) => SeoRuta),
  legal: () => import('./PaginaLegal').then(({ PaginaLegal }) => PaginaLegal),
  'eliminar-datos': () => import('../features/lukapp/components/SolicitudEliminacionDatos').then(({ SolicitudEliminacionDatos }) => SolicitudEliminacionDatos),
  app: () => {
    // Lo que AppsRoot va a pedir enseguida se pide ya. Si se esperara a que él
    // lo descubra, el panel o el acceso empezarían a bajar una vuelta de red
    // más tarde. Un fallo aquí no importa: AppsRoot lo vuelve a intentar.
    void (haySesionGuardada()
      ? import('../features/lukapp/LukAppApp')
      : import('../features/lukapp/components/LoginPanel')
    ).catch(() => undefined)
    return import('../apps-dashboard/AppsRoot').then(({ AppsRoot }) => AppsRoot)
  },
}

/**
 * Monta React encima del HTML que ya se está viendo.
 *
 * Espera a tener la pantalla antes de dibujar: `createRoot` borra lo que hay en
 * #root, y con un `lazy` aquí la portada desaparecía detrás de un «Cargando»
 * para volver a salir igual un momento después.
 */
export const montar = async (pantalla: PantallaInicial): Promise<void> => {
  const Pantalla = await PANTALLAS[pantalla]()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BarreraErrores>
        <RaizAplicacion>
          <Pantalla />
        </RaizAplicacion>
      </BarreraErrores>
    </StrictMode>,
  )
}
