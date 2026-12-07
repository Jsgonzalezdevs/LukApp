import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ChevronRight, Target } from 'lucide-react';
import { MockupTelefono } from './MockupTelefono';
import { InsigniaGooglePlay } from './InsigniaGooglePlay';
import { esAndroid } from './googlePlay';

interface HeroProps {
  onGetStarted?: () => void;
}

/**
 * La primera vista, al estilo de una página de producto: el titular arriba,
 * centrado y enorme, y el producto debajo asomándose. El teléfono no cabe
 * entero a propósito en un portátil: lo que se corta por abajo es lo que invita
 * a bajar, y al bajar el teléfono sube a encontrarse con el visitante.
 *
 * El h1 conserva la frase que busca la gente —«app de finanzas para controlar
 * tus gastos»— como antetítulo, y deja el titular corto para el ojo. Así el
 * buscador lee lo mismo de siempre y la persona lee una promesa de tres
 * palabras.
 */
export const Hero: React.FC<HeroProps> = ({ onGetStarted }) => {
  const quieto = useMovimientoReducido();
  const escenaRef = useRef<HTMLDivElement>(null);
  /* A quien llega desde un Android le sirve más la app que la web: el
     distintivo sube por encima de los botones, crece, y «Empieza gratis» se
     vuelve secundario para que haya una sola acción principal. En los demás
     se queda debajo, chico. Va en ese orden en el DOM y no solo a la vista,
     para que el lector de pantalla lo anuncie en el mismo lugar. */
  const android = esAndroid();

  /* Todo el movimiento del hero cuelga de un solo progreso de scroll. Con un
     listener por pieza, cada una leería el scroll en su propio fotograma y el
     teléfono y sus tarjetas se despegarían entre sí. */
  const { scrollYProgress } = useScroll({ target: escenaRef, offset: ['start end', 'end start'] });
  const escalaTelefono = useTransform(scrollYProgress, [0, 0.42], [0.9, 1]);
  const subidaTelefono = useTransform(scrollYProgress, [0, 1], [60, -40]);
  const brilloAura = useTransform(scrollYProgress, [0.05, 0.45], [0.35, 1]);
  /* Las tarjetas viajan a velocidades distintas del teléfono: esa diferencia
     es lo único que crea profundidad, sin sombras exageradas ni 3D. */
  const subidaIzquierda = useTransform(scrollYProgress, [0, 1], [140, -160]);
  const subidaDerecha = useTransform(scrollYProgress, [0, 1], [220, -60]);

  return (
    <section className="hero" aria-labelledby="titulo-lukapp">
      <div className="hero-texto">
        <h1 id="titulo-lukapp" className="hero-titulo">
          <span className="hero-antetitulo">App de finanzas para controlar tus gastos</span>
          <span className="hero-frase">
            Habla. <span className="hero-frase-acento">Queda anotado.</span>
          </span>
        </h1>

        <p className="hero-sub">
          Cuenta tus gastos en voz alta o sube el extracto PDF de tu banco. La IA identifica el
          monto, el comercio y la categoría de cada movimiento, sin conectarse a tu banco.
        </p>

        {android && <InsigniaGooglePlay className="hero-tienda destacada" />}

        <div className="hero-ctas">
          <button
            type="button"
            className={android ? 'boton-secundario grande' : 'boton-pill grande'}
            onClick={onGetStarted}
          >
            Empieza gratis
          </button>
          <a className="enlace-flecha" href="#demo">
            Pruébalo aquí
            <ChevronRight size={18} strokeWidth={2.2} aria-hidden />
          </a>
        </div>

        {!android && <InsigniaGooglePlay className="hero-tienda" />}
      </div>

      <div className="hero-escena" ref={escenaRef}>
        <motion.div className="hero-aura" style={quieto ? undefined : { opacity: brilloAura }} aria-hidden />

        <motion.div
          className="hero-telefono"
          style={quieto ? undefined : { scale: escalaTelefono, y: subidaTelefono }}
        >
          <MockupTelefono />
        </motion.div>

        {/* Dos avisos de vidrio a los lados, solo en pantallas anchas. Son lo
            que la app hace fuera de la pantalla principal —el registro por voz
            y el presupuesto que avisa— contado en el lenguaje de una
            notificación, que es como de verdad llega a la vida de alguien. */}
        <motion.div
          className="hero-aviso izquierda vidrio"
          style={quieto ? undefined : { y: subidaIzquierda }}
          aria-hidden
        >
          <span className="hero-aviso-icono" style={{ background: 'rgb(245 158 11 / 0.16)' }}>🍔</span>
          <span className="hero-aviso-texto">
            <strong>Almuerzo</strong>
            <small>Comida · anotado por voz</small>
          </span>
          <span className="hero-aviso-monto monto-salida">−$45.000</span>
        </motion.div>

        <motion.div
          className="hero-aviso derecha vidrio"
          style={quieto ? undefined : { y: subidaDerecha }}
          aria-hidden
        >
          <span className="hero-aviso-icono hero-aviso-icono-meta">
            <Target size={18} strokeWidth={2} />
          </span>
          <span className="hero-aviso-texto">
            <strong>Presupuesto de comida</strong>
            <small>Te quedan $180.000 este mes</small>
            <span className="hero-aviso-riel">
              <span style={{ width: '78%' }} />
            </span>
          </span>
        </motion.div>
      </div>
    </section>
  );
};
