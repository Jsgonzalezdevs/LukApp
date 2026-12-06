import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Pause, Play, Smartphone, Wand2, Zap } from 'lucide-react';
import { CURVA_SUAVE } from './curva';
import { Reveal } from './primitivas';
import { useMovimientoReducido } from '../../lib/useMovimientoReducido';

// El atajo firmado que sirve la web (scripts/atajos/generar_atajos.py); el de iCloud apuntaba a un servidor inexistente.
const URL_ATAJO_APPLE_PAY = `/atajos/${encodeURIComponent('LukApp Apple Pay')}.shortcut`;

const PASOS = [
  {
    titulo: 'Importa el atajo',
    texto: (
      <>
        Toca <strong>«Instalar el atajo»</strong> y agrégalo cuando se abra la app Atajos en tu iPhone.
      </>
    ),
  },
  {
    titulo: 'Configura la automatización',
    texto: (
      <>
        En <strong>Atajos → Automatización → Nueva automatización</strong>, elige <strong>Wallet</strong>,
        agrega las tarjetas que quieras automatizar y marca <strong>«Ejecutar de inmediato»</strong>. Toca
        Siguiente y elige el atajo que importaste.
      </>
    ),
  },
  {
    titulo: 'Pruébalo la primera vez',
    texto: (
      <>
        Haz el primer pago con el teléfono desbloqueado para conceder el permiso de red. Después funciona
        siempre solo, sin tener que desbloquearlo.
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
        <span className="ap-icono app-atajos">
          <Wand2 size={26} strokeWidth={2} />
        </span>
        <strong>LukApp Apple Pay</strong>
        <small>Agregar atajo a tu iPhone</small>
        <span className="ap-boton">Obtener atajo</span>
      </div>
    );
  }
  if (paso === 1) {
    return (
      <div className="ap-pantalla">
        <span className="ap-supertitulo">Automatización</span>
        <strong className="ap-titulo">Al usar Apple Pay</strong>
        <div className="ap-lista">
          <div>
            <span>Tarjeta</span>
            <span>Cualquier tarjeta</span>
          </div>
          <div>
            <span>Ejecutar</span>
            <span className="ap-activo">De inmediato</span>
          </div>
        </div>
        <span className="ap-nota">
          <Check size={13} strokeWidth={2.6} /> Se ejecutará en segundo plano
        </span>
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
  const [versionIos, setVersionIos] = useState<'actual' | 'beta'>('actual');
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
              Necesitas un iPhone con Apple Pay y la app LukApp instalada.
            </span>
          </div>
        </Reveal>

        <div className="ap-guia">
          <Reveal className="ap-guia-cabecera">
            <h3>Cómo activarlo</h3>
            <p>Menos de dos minutos, una sola vez.</p>

            <div className="ap-version" role="group" aria-label="Versión de iOS">
              {(
                [
                  { valor: 'actual', texto: 'iOS 26 y anteriores' },
                  { valor: 'beta', texto: 'iOS 27' },
                ] as const
              ).map(({ valor, texto }) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={versionIos === valor}
                  className={versionIos === valor ? 'activo' : ''}
                  onClick={() => setVersionIos(valor)}
                >
                  {versionIos === valor && (
                    <motion.span
                      layoutId="ap-version-indicador"
                      className="ap-version-indicador"
                      transition={movimientoReducido ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }}
                    />
                  )}
                  <span className="ap-version-texto">
                    {texto}
                    {valor === 'beta' && <span className="ap-beta">Beta</span>}
                  </span>
                </button>
              ))}
            </div>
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
                  Se abre en la app Atajos de tu iPhone · {versionIos === 'actual' ? 'iOS 26 y anteriores' : 'iOS 27'}
                </span>
              </Reveal>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
