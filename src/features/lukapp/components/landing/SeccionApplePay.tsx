import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, KeyRound, Pause, Play, Smartphone, Wand2, Zap } from 'lucide-react';
import { CURVA_SUAVE } from './curva';
import { Reveal } from './primitivas';
import { useMovimientoReducido } from '../../lib/useMovimientoReducido';

// El atajo firmado que sirve la web (scripts/atajos/generar_atajos.py); el de iCloud apuntaba a un servidor inexistente.
const URL_ATAJO_APPLE_PAY = `/atajos/${encodeURIComponent('LukApp Apple Pay')}.shortcut`;

/* Los mismos pasos que da la app en Ajustes → Registro automático (PanelAtajos):
   el atajo pide una llave al instalarlo y trae su propio disparador de Wallet. */
const PASOS = [
  {
    titulo: 'Crea tu llave',
    texto: (
      <>
        En LukApp, entra a <strong>Más → Registro automático</strong> y toca <strong>«Crear mi llave»</strong>.
        Cópiala. No es la clave de tu banco.
      </>
    ),
  },
  {
    titulo: 'Añade el atajo',
    texto: (
      <>
        Toca <strong>«Instalar el atajo»</strong>, agrégalo en la app Atajos y pega tu llave cuando te la pida.
      </>
    ),
  },
  {
    titulo: 'Permite y paga',
    texto: (
      <>
        Deja que se ejecute con las transacciones de <strong>Wallet</strong>. Desde ahí, cada pago con Apple Pay
        te llega como «✅ Anotado en LukApp».
      </>
    ),
  },
];

/* Las cuatro pantallas del teléfono de la demo. Cada una dice una sola cosa,
   como los pasos de una configuración de iOS. */
const PantallaPaso: React.FC<{ paso: number }> = ({ paso }) => {
  if (paso === 0) {
    return (
      <div className="ap-pantalla centrada">
        <span className="ap-icono app-listo">
          <KeyRound size={26} strokeWidth={2} />
        </span>
        <strong>Tu llave de LukApp</strong>
        <small>atj_••••••••••</small>
        <span className="ap-boton">Copiar</span>
      </div>
    );
  }
  if (paso === 1) {
    return (
      <div className="ap-pantalla centrada">
        <span className="ap-icono app-atajos">
          <Wand2 size={26} strokeWidth={2} />
        </span>
        <strong>LukApp Apple Pay</strong>
        <small>Pega tu llave para agregarlo</small>
        <span className="ap-boton">Añadir atajo</span>
      </div>
    );
  }
  if (paso === 2) {
    return (
      <div className="ap-pantalla centrada">
        <span className="ap-icono app-wallet">
          <Smartphone size={26} strokeWidth={2} />
        </span>
        <strong>Pago con Apple Pay</strong>
        <small>Starbucks · $18.500 COP</small>
        <span className="ap-detectado">
          <Zap size={13} strokeWidth={2.4} /> Detectado por Atajos
        </span>
      </div>
    );
  }
  return (
    <div className="ap-pantalla centrada">
      <span className="ap-icono app-listo">
        <Check size={28} strokeWidth={3} />
      </span>
      <strong>Anotado en LukApp</strong>
      <small>Categorizado como Café &amp; Snacks</small>
      <span className="ap-pastilla">Saldo y métricas al día</span>
    </div>
  );
};

/**
 * Apple Pay se cuenta sobre negro, como una página de producto cuando cambia de
 * capítulo. El cambio de fondo le dice al visitante que esto es otra cosa
 * —algo que se configura una vez en el iPhone— sin un solo título que lo
 * anuncie, y la vuelta al blanco después cierra el paréntesis.
 */
export const SeccionApplePay: React.FC = () => {
  const movimientoReducido = useMovimientoReducido();
  const [animandoDemo, setAnimandoDemo] = useState(true);
  const [pasoVisual, setPasoVisual] = useState(0);

  useEffect(() => {
    if (movimientoReducido) {
      setPasoVisual(0);
      return;
    }
    if (!animandoDemo) return;
    const intervalo = setInterval(() => {
      setPasoVisual((prev) => (prev + 1) % 4);
    }, 2800);
    return () => clearInterval(intervalo);
  }, [animandoDemo, movimientoReducido]);

  return (
    <section className="applepay seccion seccion-oscura" id="apple-pay">
      <div className="lp-contenedor">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta ap-etiqueta">
            <Smartphone size={15} strokeWidth={2} aria-hidden />
            Solo iPhone · Apple Pay
          </span>
          <h2 className="seccion-titulo">
            Cada pago con Apple Pay, <span className="texto-titanio">registrado solo.</span>
          </h2>
          <p className="seccion-sub">
            Configuras el atajo una vez y listo: cada compra con Apple Pay entra a LukApp sin que hagas
            nada.
          </p>
          <div className="ap-cta">
            <a href={URL_ATAJO_APPLE_PAY} target="_blank" rel="noopener noreferrer" className="boton-pill claro grande">
              <Wand2 size={18} strokeWidth={2} aria-hidden />
              Instalar el atajo
            </a>
            <span className="ap-requisito">
              Necesitas un iPhone con Apple Pay, iOS 27 o posterior y tu cuenta de LukApp, que es gratis.
            </span>
          </div>
        </Reveal>

        <div className="ap-guia">
          <Reveal className="ap-guia-cabecera">
            <h3>Cómo activarlo</h3>
            <p>Menos de dos minutos, una sola vez.</p>

          </Reveal>

          <div className="ap-guia-cuerpo">
            <Reveal className="ap-demo" delay={0.05}>
              <div className="ap-telefono">
                <span className="ap-isla" />
                <div className="ap-telefono-pantalla">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={pasoVisual}
                      className="ap-telefono-paso"
                      initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -14, filter: 'blur(4px)' }}
                      transition={{ duration: 0.45, ease: CURVA_SUAVE }}
                    >
                      <PantallaPaso paso={pasoVisual} />
                    </motion.div>
                  </AnimatePresence>

                  <div className="ap-puntos">
                    {[0, 1, 2, 3].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPasoVisual(idx)}
                        aria-label={`Ver paso ${idx + 1}`}
                        aria-current={pasoVisual === idx ? 'step' : undefined}
                      >
                        <span aria-hidden className={pasoVisual === idx ? 'activo' : ''} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="ap-pausa"
                onClick={() => setAnimandoDemo(!animandoDemo)}
                aria-label={animandoDemo ? 'Pausar animación' : 'Reanudar animación'}
              >
                {animandoDemo ? <Pause size={13} strokeWidth={2.4} /> : <Play size={13} strokeWidth={2.4} />}
                {animandoDemo ? 'Pausar' : 'Reproducir'}
              </button>
            </Reveal>

            <ol className="ap-pasos">
              {PASOS.map(({ titulo, texto }, i) => (
                <Reveal as="li" className="ap-paso" key={titulo} delay={0.08 + i * 0.08}>
                  <span className="ap-paso-numero">{i + 1}</span>
                  <div>
                    <h4>{titulo}</h4>
                    <p>{texto}</p>
                  </div>
                </Reveal>
              ))}
              <Reveal as="li" className="ap-paso-final" delay={0.32}>
                <a href={URL_ATAJO_APPLE_PAY} target="_blank" rel="noopener noreferrer" className="boton-pill claro">
                  <Wand2 size={16} strokeWidth={2} aria-hidden />
                  Instalar el atajo
                </a>
                <span>
                  Se abre en la app Atajos de tu iPhone · iOS 27 o posterior
                </span>
              </Reveal>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
