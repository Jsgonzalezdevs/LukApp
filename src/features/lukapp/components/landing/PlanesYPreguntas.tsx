import React from 'react';
import { Check, ChevronDown, MessageCircle, Users } from 'lucide-react';
import { PLANES_PUBLICOS } from '../../seo/planes';
import { PREGUNTAS_PORTADA } from '../../seo/preguntasPortada';
import { Reveal } from './primitivas';

/**
 * Lo que la portada no contaba y Google terminó atribuyéndole a otras apps:
 * finanzas compartidas, el asesor con IA, los planes con su precio y las
 * preguntas frecuentes. Los textos salen de seo/planes.ts y
 * seo/preguntasPortada.ts, los mismos del HTML estático y de los datos
 * estructurados de index.html.
 */
export const PlanesYPreguntas: React.FC<{ onGetStarted?: () => void }> = ({ onGetStarted }) => (
  <>
    <section className="seccion juntos" id="compartidas" aria-labelledby="titulo-juntos">
      <div className="lp-contenedor ancho">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta">Más que un cuaderno</span>
          <h2 id="titulo-juntos" className="seccion-titulo">
            En pareja o en familia. <span className="tono-suave">Y con alguien a quien preguntarle.</span>
          </h2>
        </Reveal>
        <div className="juntos-rejilla">
          <Reveal className="juntos-tarjeta" delay={0.04}>
            <span className="juntos-icono" aria-hidden><Users size={22} strokeWidth={2} /></span>
            <h3>Finanzas compartidas</h3>
            <p>
              Crea un espacio e invita a tu pareja, tu familia o tus roomies, cada uno con su cuenta. Anotan juntos los
              gastos comunes, ven quién pagó y quién le debe a quién, y cada persona puede pasar su parte a sus finanzas
              personales.
            </p>
          </Reveal>
          <Reveal className="juntos-tarjeta" delay={0.08}>
            <span className="juntos-icono" aria-hidden><MessageCircle size={22} strokeWidth={2} /></span>
            <h3>Luki, tu asesor con IA</h3>
            <p>
              Pregúntale en español cuánto puedes gastar hoy, cómo vas con tus deudas o en qué se te está yendo la plata.
              Responde con tus propios números, no con consejos genéricos.
            </p>
          </Reveal>
        </div>
      </div>
    </section>

    <section className="seccion seccion-gris planes" id="planes" aria-labelledby="titulo-planes">
      <div className="lp-contenedor ancho">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta">Planes</span>
          <h2 id="titulo-planes" className="seccion-titulo">
            Empieza gratis. <span className="tono-suave">Sube cuando lo necesites.</span>
          </h2>
          <p className="seccion-sub">Sin conectar tu banco. Premium se paga por mes o por año: en la web no se renueva solo, y en Android lo cancelas cuando quieras desde Google Play.</p>
        </Reveal>
        <div className="planes-rejilla">
          {[PLANES_PUBLICOS.gratis, PLANES_PUBLICOS.premium].map((plan, i) => (
            <Reveal key={plan.nombre} className={`plan-tarjeta ${i === 1 ? 'destacado' : ''}`} delay={0.04 * (i + 1)}>
              <h3>{plan.nombre}</h3>
              <p className="plan-precio">{plan.precio}</p>
              <ul>
                {plan.incluye.map((linea) => (
                  <li key={linea}><Check size={16} strokeWidth={2.6} aria-hidden />{linea}</li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
        {onGetStarted && (
          <Reveal className="planes-accion" delay={0.12}>
            <button type="button" className="boton-pill grande" onClick={onGetStarted}>Empieza gratis</button>
          </Reveal>
        )}
      </div>
    </section>

    <section className="seccion preguntas" id="preguntas" aria-labelledby="titulo-preguntas">
      <div className="lp-contenedor">
        <Reveal as="header" className="seccion-cabecera">
          <h2 id="titulo-preguntas" className="seccion-titulo">Preguntas frecuentes</h2>
        </Reveal>
        <div className="preguntas-lista">
          {PREGUNTAS_PORTADA.map(({ pregunta, respuesta }) => (
            <details key={pregunta} className="pregunta">
              <summary>
                <h3>{pregunta}</h3>
                <ChevronDown size={20} strokeWidth={2.2} aria-hidden />
              </summary>
              <p>{respuesta}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  </>
);
