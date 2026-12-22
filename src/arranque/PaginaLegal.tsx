import { useEffect } from 'react'
import '../features/lukapp/lukapp.css'
import { LegalLukApp } from '../features/lukapp/components/LegalLukApp'
import { registrarVisita } from '../lib/visita'

const volver = () => window.location.assign('/')

/**
 * Los términos y la privacidad abiertos desde un enlace. Antes pasaban por
 * AppsRoot, y leer un texto público bajaba Supabase y preguntaba por la sesión.
 */
export const PaginaLegal = () => {
  useEffect(() => { registrarVisita() }, [])
  return <LegalLukApp onVolver={volver} />
}
