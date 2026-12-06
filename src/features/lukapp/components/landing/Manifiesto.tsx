import React, { useRef } from 'react';
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { useMovimientoReducido } from '../../lib/useMovimientoReducido';

/* Las frases cortas del final van con su propio punto: al encenderse una por
   una, cada «Sin…» cae como un golpe y no como una lista. */
const TEXTO =
  'Anotar un gasto debería tomar lo mismo que contarlo. En LukApp hablas, escribes como en un chat o subes el extracto del banco, y cada movimiento queda en su categoría. Sin formularios. Sin hojas de cálculo. Sin conectar tu banco.';

const PALABRAS = TEXTO.split(' ');

const Palabra: React.FC<{ progreso: MotionValue<number>; desde: number; hasta: number; children: string }> = ({
  progreso,
  desde,
  hasta,
  children,
}) => {
  const opacidad = useTransform(progreso, [desde, hasta], [0.16, 1]);
  return (
    <motion.span className="manifiesto-palabra" style={{ opacity: opacidad }}>
      {children}{' '}
    </motion.span>
  );
};

/**
 * El párrafo que se enciende con el scroll.
 *
 * Es la única sección sin imagen y por eso tiene que ganarse el sitio con el
 * ritmo: cada palabra pasa de gris a tinta justo cuando el ojo llega a ella, y
 * el visitante lee a la velocidad a la que baja. Sin movimiento, el texto se
 * muestra entero y quieto — el mensaje no depende del efecto.
 */
export const Manifiesto: React.FC = () => {
  const quieto = useMovimientoReducido();
  const ref = useRef<HTMLParagraphElement>(null);
  /* Empieza cuando el párrafo asoma por abajo y termina antes de que llegue
     arriba: así la última palabra se enciende con todo el texto todavía a la
     vista, y no cuando ya se está yendo. */
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.5'] });

  return (
    <section className="manifiesto" aria-label="Por qué LukApp">
      <p ref={ref} className="manifiesto-texto">
        {quieto
          ? TEXTO
          : PALABRAS.map((palabra, i) => (
              <Palabra
                key={`${palabra}-${i}`}
                progreso={scrollYProgress}
                desde={i / PALABRAS.length}
                hasta={(i + 1) / PALABRAS.length}
              >
                {palabra}
              </Palabra>
            ))}
      </p>
    </section>
  );
};
