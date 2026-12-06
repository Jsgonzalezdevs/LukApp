import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import React from 'react';
import { motion } from 'framer-motion';
import { Landmark } from 'lucide-react';
import {
  TARIFA_GMF,
  TOPE_EXENTO_UVT,
  UVT_POR_DEFECTO,
  gmfDe,
  topeExentoCop
} from '../../lib/gmf';
import { formatCop } from '../../lib/formatCop';
import { CURVA_SUAVE } from './curva';
import { Contador, Reveal } from './primitivas';
import { useEnPantalla } from './ganchos';

/* Las cifras salen de lib/gmf.ts, no están escritas a mano aquí: cuando la DIAN
   mueva la UVT en enero y alguien actualice esa constante, la landing se corrige
   sola en vez de quedar mintiendo. */
const TOPE = topeExentoCop(UVT_POR_DEFECTO);
const CONSUMIDO = 12_640_000;
const PCT = CONSUMIDO / TOPE;

const RADIO = 78;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

export const Cupo4x1000: React.FC = () => {
  const quieto = useMovimientoReducido();
  const { ref, enVista } = useEnPantalla<HTMLDivElement>(0.4);
  const restante = TOPE - CONSUMIDO;

  return (
    <section className="gmf seccion" id="cuatro-por-mil">
      <div className="lp-contenedor">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta">
            <Landmark size={15} strokeWidth={2} aria-hidden />
            Solo para Colombia
          </span>
          <h2 className="seccion-titulo">
            Tu cupo del 4×1000, <span className="tono-suave">contado de verdad.</span>
          </h2>
          <p className="seccion-sub">
            Ninguna app de finanzas hecha afuera sabe qué es el GMF. LukApp lleva la cuenta de tus{' '}
            {TOPE_EXENTO_UVT} UVT exentas al mes, repartidas entre todas tus cuentas como manda la norma
            desde diciembre de 2024, y te dice cuánto te va a costar mover la plata antes de que la muevas.
          </p>
        </Reveal>

        <Reveal className="gmf-tarjeta" delay={0.08}>
          <div className="gmf-visual">
            <div className="gmf-medidor" ref={ref}>
              <svg viewBox="0 0 200 200" role="img" aria-label={`Cupo consumido: ${formatCop(CONSUMIDO)} de ${formatCop(TOPE)}`}>
                <defs>
                  {/* El arco va en el color de la marca y no en verde o rojo:
                      cupo usado no es plata que entró ni que salió. */}
                  <linearGradient id="gmf-degradado" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" style={{ stopColor: 'var(--lp-acento-claro)' }} />
                    <stop offset="100%" style={{ stopColor: 'var(--lp-acento)' }} />
                  </linearGradient>
                </defs>
                <circle className="gmf-riel" cx="100" cy="100" r={RADIO} />
                <motion.circle
                  className="gmf-arco"
                  cx="100"
                  cy="100"
                  r={RADIO}
                  stroke="url(#gmf-degradado)"
                  strokeDasharray={CIRCUNFERENCIA}
                  initial={quieto ? false : { strokeDashoffset: CIRCUNFERENCIA }}
                  animate={enVista ? { strokeDashoffset: CIRCUNFERENCIA * (1 - PCT) } : undefined}
                  transition={{ duration: 1.6, ease: CURVA_SUAVE, delay: 0.2 }}
                />
              </svg>

              <div className="gmf-centro">
                <span className="gmf-pct">
                  <Contador hasta={Math.round(PCT * 100)} formato={(n) => `${Math.round(n)}%`} />
                </span>
                <span className="gmf-centro-etq">del cupo usado</span>
              </div>
            </div>

            <div className="gmf-leyenda">
              <span className="gmf-leyenda-item usado">
                Usado <strong>{formatCop(CONSUMIDO)}</strong>
              </span>
              <span className="gmf-leyenda-item libre">
                Te queda <strong>{formatCop(restante)}</strong>
              </span>
            </div>
          </div>

          <div className="gmf-ficha">
            <dl className="gmf-datos">
              <div>
                <dt>Tope exento del mes</dt>
                <dd>{formatCop(TOPE)}</dd>
              </div>
              <div>
                <dt>Tarifa</dt>
                <dd>{(TARIFA_GMF * 1000).toFixed(0)} por mil</dd>
              </div>
              <div>
                <dt>Un retiro de $1.000.000 fuera del cupo</dt>
                <dd className="monto-salida">cuesta {formatCop(gmfDe(1_000_000))}</dd>
              </div>
            </dl>
            <p className="gmf-fuente">{UVT_POR_DEFECTO.fuente}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
