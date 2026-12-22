import type { ReactNode } from 'react'
import { MotionConfig } from 'framer-motion'
import { useMovimientoReducido } from './features/lukapp/lib/useMovimientoReducido'

/**
 * Lo que envuelve a todas las pantallas: el ritmo de las animaciones y el
 * respeto a quien pidió menos movimiento en su sistema. Qué pantalla se abre lo
 * decide src/arranque/.
 */
export const RaizAplicacion = ({ children }: { children: ReactNode }) => {
  const movimientoReducido = useMovimientoReducido()
  return (
    <MotionConfig
      reducedMotion={movimientoReducido ? 'always' : 'never'}
      skipAnimations={movimientoReducido}
      transition={{ type: 'tween', duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </MotionConfig>
  )
}
