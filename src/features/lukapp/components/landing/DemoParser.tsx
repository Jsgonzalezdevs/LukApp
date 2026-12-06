import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, Calendar, Check, CreditCard, Sparkles, User } from 'lucide-react';
import { parseTransaction } from '../../lib/parseTransaction';
import { CATALOGO_BASE, sugerirEmojiCategoria } from '../../categorias';
import { formatCop } from '../../lib/formatCop';
import { CURVA_SUAVE } from './curva';
import { Reveal } from './primitivas';

const EJEMPLOS = [
  'gasté 45k en pizza',
  'uber a casa 12k ayer',
  'mercado en el éxito 180 mil',
  'le presté 50 lucas a Andrés',
  'me pagaron 2 millones',
  'netflix 38900'
];

const NOMBRE_PAGO: Record<string, string> = {
  efectivo: 'Efectivo',
  tarjeta_credito: 'Tarjeta de crédito',
  tarjeta_debito: 'Tarjeta débito',
  transferencia: 'Transferencia'
};

/** "2026-08-19" -> "19 de agosto", que es como se lee una fecha en la app. */
const diaLegible = (iso: string): string => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long'
  });
};

export const DemoParser: React.FC = () => {
  const [texto, setTexto] = useState(EJEMPLOS[0]);
  const quieto = useMovimientoReducido();

  /* El mismo parseTransaction que corre dentro de la app. La landing no simula
     el resultado: lo calcula, así que lo que el visitante ve aquí es
     exactamente lo que va a pasar cuando escriba eso mismo adentro. */
  const leido = useMemo(() => parseTransaction(texto), [texto]);
  const categoria = CATALOGO_BASE.de(leido.category);

  const nombreCategoriaDinamico = useMemo(() => {
    const desc = (leido.description || '').toLowerCase();
    if (
      desc.includes('perro') ||
      desc.includes('gato') ||
      desc.includes('mascota') ||
      desc.includes('veterin') ||
      desc.includes('purina') ||
      desc.includes('whiskas') ||
      desc.includes('concentrado')
    ) {
      return 'Mascotas';
    }
    return categoria.nombre;
  }, [leido.description, categoria.nombre]);

  const emojiCategoria = useMemo(
    () => sugerirEmojiCategoria(leido.description || '') || categoria.emoji,
    [leido.description, categoria.emoji]
  );

  const insignias = [
    leido.dateOverride && {
      clave: 'fecha',
      Icono: Calendar,
      texto: diaLegible(leido.dateOverride)
    },
    leido.signals.paymentMethod !== 'desconocido' && {
      clave: 'pago',
      Icono: CreditCard,
      texto: NOMBRE_PAGO[leido.signals.paymentMethod] ?? leido.signals.paymentMethod
    },
    leido.signals.destinatario && {
      clave: 'quien',
      Icono: User,
      texto: leido.signals.destinatario
    }
  ].filter(Boolean) as { clave: string; Icono: typeof Calendar; texto: string }[];

  const porcentaje = Math.round(leido.confidence * 100);

  return (
    <section className="demo seccion seccion-gris" id="demo">
      <div className="lp-contenedor">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta">Pruébalo aquí mismo</span>
          <h2 className="seccion-titulo">
            Escribe como hablas. <span className="tono-suave">LukApp hace el resto.</span>
          </h2>
          <p className="seccion-sub">
            Prueba una frase o escribe la tuya. No está pregrabado: es el mismo motor que organiza
            tus movimientos dentro de la app.
          </p>
        </Reveal>

        <Reveal className="demo-panel" delay={0.08}>
          {/* El campo es el protagonista, como la barra de búsqueda del
              sistema: grande, redondo y con un halo que se enciende al
              escribir. El halo es lo que dice «esto está escuchando» sin
              poner un texto que lo explique. */}
          <label className="demo-campo">
            <span className="demo-campo-halo" aria-hidden />
            <span className="demo-campo-cuerpo">
              <Sparkles className="demo-campo-icono" size={20} strokeWidth={1.9} aria-hidden />
              <input
                type="text"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="gasté 30 mil en almuerzo"
                aria-label="Escribe un gasto en lenguaje natural"
                spellCheck={false}
                autoComplete="off"
                enterKeyHint="done"
              />
              <span className="demo-motor">
                <i aria-hidden /> Motor real
              </span>
            </span>
          </label>

          <div className="demo-ejemplos" role="group" aria-label="Frases de ejemplo">
            {EJEMPLOS.map((frase) => (
              <button
                key={frase}
                type="button"
                className={`demo-chip ${frase === texto ? 'activo' : ''}`}
                onClick={() => setTexto(frase)}
                aria-pressed={frase === texto}
              >
                {frase}
              </button>
            ))}
          </div>

          <div className="demo-flujo" aria-hidden>
            <span />
            <ArrowDown size={15} strokeWidth={2} />
            <span />
          </div>

          <div className="demo-resultado" aria-live="polite">
            <div className="demo-resultado-cabecera">
              <span>LukApp lo ordena</span>
              {leido.amount !== null && <span className="demo-claridad">{porcentaje}% claro</span>}
            </div>

            {leido.amount === null ? (
              <p className="demo-vacio">
                Escribe un monto como «30 mil», «45k» o «50 lucas» y LukApp arma el movimiento aquí.
              </p>
            ) : (
              <>
                <div className="demo-fila">
                  <span className="demo-emoji" aria-hidden="true">
                    {emojiCategoria}
                  </span>

                  {/* Descripción, categoría y monto se pintan sin transición de
                      salida a propósito. Con una, el nodo viejo sigue montado
                      mientras el nuevo entra, y durante ese rato la tarjeta
                      enseña el monto de la frase anterior junto a la categoría de
                      la nueva — se lee como un error de cálculo. */}
                  <div className="demo-textos">
                    <span className="demo-desc">{leido.description || 'Movimiento'}</span>
                    <span className="demo-categoria">{nombreCategoriaDinamico}</span>
                  </div>

                  <span className={`demo-monto ${leido.kind === 'ingreso' ? 'monto-entrada' : 'monto-salida'}`}>
                    {leido.kind === 'ingreso' ? '+' : '−'}
                    {formatCop(leido.amount)}
                  </span>
                </div>

                {insignias.length > 0 && (
                  <div className="demo-insignias">
                    <AnimatePresence initial={false}>
                      {insignias.map(({ clave, Icono: Ins, texto: t }) => (
                        <motion.span
                          key={clave}
                          className="demo-insignia"
                          initial={quieto ? false : { opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={quieto ? undefined : { opacity: 0, y: 5 }}
                          transition={{ duration: 0.18 }}
                        >
                          <Ins size={13} strokeWidth={2} aria-hidden />
                          {t}
                        </motion.span>
                      ))}
                    </AnimatePresence>
                  </div>
                )}

                <div className="demo-pie">
                  <div className="demo-barra" aria-hidden="true">
                    <motion.span
                      className="demo-barra-lleno"
                      animate={{ width: `${porcentaje}%` }}
                      transition={{ duration: quieto ? 0 : 0.5, ease: CURVA_SUAVE }}
                    />
                  </div>
                  <span className="demo-listo">
                    <Check size={14} strokeWidth={2.4} aria-hidden />
                    Listo para confirmar
                  </span>
                </div>
              </>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
};
