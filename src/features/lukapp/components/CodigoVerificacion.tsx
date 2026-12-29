import React, { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type Transition } from 'framer-motion';
import { useMovimientoReducido } from '../lib/useMovimientoReducido';

export type FaseCodigo = 'escribiendo' | 'comprobando' | 'error' | 'exito';

interface CodigoVerificacionProps {
  valor: string;
  onCambiar: (valor: string) => void;
  fase: FaseCodigo;
  largo?: number;
  inputRef?: React.Ref<HTMLInputElement>;
  etiqueta?: string;
}

/*
 * Medidas del lienzo. Todo se dibuja en coordenadas fijas de 272 × 96 y se
 * escala al ancho disponible: así las dos cápsulas siempre se encuentran en el
 * mismo punto, sin importar el tamaño del celular.
 */
const ANCHO = 272;
const ALTO = 96;
const CAPSULA = { alto: 52, arriba: 22, ancho: 128 };
const CIRCULO = 76;

type Caja = { left: number; top: number; width: number; height: number };

const separadas: [Caja, Caja] = [
  { left: 0, top: CAPSULA.arriba, width: CAPSULA.ancho, height: CAPSULA.alto },
  { left: ANCHO - CAPSULA.ancho, top: CAPSULA.arriba, width: CAPSULA.ancho, height: CAPSULA.alto },
];

// Se traslapan lo que dejan los dígitos del medio. Como las puntas son redondas,
// queda una cintura entre las dos: la tapa el puente.
const unidas: [Caja, Caja] = [
  { left: 0, top: CAPSULA.arriba, width: 146, height: CAPSULA.alto },
  { left: ANCHO - 146, top: CAPSULA.arriba, width: 146, height: CAPSULA.alto },
];

// Las dos terminan en el mismo sitio. Como se traslapan todo el camino, no se
// ven dos piezas moviéndose sino una píldora que se recoge.
const circulo: Caja = {
  left: (ANCHO - CIRCULO) / 2,
  top: (ALTO - CIRCULO) / 2,
  width: CIRCULO,
  height: CIRCULO,
};
const recogidas: [Caja, Caja] = [circulo, circulo];

const puente = (ancho: number, alto: number): Caja => ({
  left: (ANCHO - ancho) / 2,
  top: (ALTO - alto) / 2,
  width: ancho,
  height: alto,
});
const puenteUnidas = puente(36, CAPSULA.alto);
// Se angosta al crecer: es recto, y con el mismo ancho sus esquinas asomarían del círculo.
const puenteCirculo = puente(20, CIRCULO - 3);

const resorte: Transition = { type: 'spring', stiffness: 320, damping: 26 };
// Sin rebote: el ancho y el alto cambian a la vez, y pasarse de largo
// aplastaría el círculo justo cuando el chulo empieza a dibujarse.
const recoger: Transition = { type: 'spring', duration: 0.6, bounce: 0 };

/**
 * Las seis casillas del código, partidas en dos cápsulas de tres. Un solo
 * `<input>` invisible recibe el teclado, el pegado y el autocompletado del
 * sistema (`one-time-code`); lo demás es dibujo y va oculto a los lectores.
 */
export const CodigoVerificacion: React.FC<CodigoVerificacionProps> = ({
  valor,
  onCambiar,
  fase,
  largo = 6,
  inputRef,
  etiqueta = `Código de verificación de ${largo} dígitos`,
}) => {
  const reducido = useMovimientoReducido();
  const [enfocado, setEnfocado] = useState(false);
  const [escala, setEscala] = useState(1);
  const marco = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const nodo = marco.current;
    if (!nodo || typeof ResizeObserver === 'undefined') return;
    const medir = () => setEscala(Math.min(1, nodo.clientWidth / ANCHO));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  const mitad = Math.ceil(largo / 2);
  const grupos = [
    Array.from({ length: mitad }, (_, i) => i),
    Array.from({ length: largo - mitad }, (_, i) => i + mitad),
  ];
  const lleno = (grupo: number[]) => grupo.every((i) => i < valor.length);
  const cajas = fase === 'exito' ? recogidas : fase === 'comprobando' ? unidas : separadas;
  const editable = fase === 'escribiendo';

  const cambiar = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editable) return;
    onCambiar(e.target.value.replace(/\D/g, '').slice(0, largo));
  };

  return (
    <div ref={marco} className="relative w-full" style={{ height: ALTO * escala }}>
      <motion.div
        aria-hidden="true"
        className="absolute left-1/2 top-0"
        style={{ width: ANCHO, height: ALTO, marginLeft: -ANCHO / 2, scale: escala, originY: 0 }}
        animate={fase === 'error' && !reducido ? { x: [0, -10, 10, -7, 7, -3, 0] } : { x: 0 }}
        transition={{ duration: 0.45 }}
      >
        <motion.div
          className="absolute transition-[background-color] duration-500 ease-out"
          style={{ background: fase === 'exito' ? 'var(--fin-in)' : 'var(--fin-ink)' }}
          initial={false}
          animate={{
            ...(fase === 'exito' ? puenteCirculo : puenteUnidas),
            opacity: fase === 'comprobando' || fase === 'exito' ? 1 : 0,
          }}
          transition={
            reducido
              ? { duration: 0 }
              : { ...recoger, opacity: fase === 'comprobando' ? { delay: 0.12, duration: 0.16 } : { duration: 0.06 } }
          }
        />

        {grupos.map((grupo, g) => {
          const completo = lleno(grupo);
          const oscuro = fase === 'comprobando' || (fase === 'escribiendo' && completo);
          const suelta = fase === 'escribiendo' && completo;
          return (
            <motion.div
              key={g}
              data-capsula={g}
              className="absolute flex items-center justify-evenly overflow-hidden rounded-full transition-[background-color,box-shadow] duration-500 ease-out"
              style={{
                background:
                  fase === 'exito'
                    ? 'var(--fin-in)'
                    : oscuro
                      ? 'var(--fin-ink)'
                      : 'var(--fin-soft)',
                // Unidas no llevan sombra: la de una caía sobre la otra y marcaba la junta.
                boxShadow: suelta
                  ? '0 10px 24px -10px rgb(0 0 0 / 0.45)'
                  : oscuro || fase === 'exito'
                    ? '0 0 0 0 rgb(0 0 0 / 0)'
                    : 'inset 0 1px 2px rgb(0 0 0 / 0.06)',
                zIndex: g + 1,
              }}
              initial={false}
              animate={{
                ...cajas[g],
                rotate: suelta && !reducido ? [0, g === 0 ? -5 : 5, g === 0 ? 1.5 : -1.5, 0] : 0,
              }}
              transition={
                reducido
                  ? { duration: 0 }
                  : {
                      ...(fase === 'exito' ? recoger : resorte),
                      rotate: { duration: 0.42, ease: 'easeOut' },
                    }
              }
            >
              {grupo.map((i) => (
                <Casilla
                  key={i}
                  digito={valor[i]}
                  activa={editable && enfocado && i === valor.length}
                  oscuro={oscuro}
                  oculto={fase === 'exito'}
                  reducido={reducido}
                />
              ))}
            </motion.div>
          );
        })}

        <AnimatePresence>
          {fase === 'comprobando' && !reducido ? (
            <motion.div
              key="brillo"
              className="pointer-events-none absolute overflow-hidden rounded-full"
              style={{ left: 0, top: CAPSULA.arriba, width: ANCHO, height: CAPSULA.alto, zIndex: 3 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              // Rápido: mide lo que la píldora entera, y si tarda asoma cuando ella se recoge.
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
            >
              <motion.span
                className="absolute inset-y-0 w-1/3"
                style={{
                  background:
                    'linear-gradient(100deg, transparent, rgb(255 255 255 / 0.22) 45%, rgb(255 255 255 / 0.32) 50%, rgb(255 255 255 / 0.22) 55%, transparent)',
                }}
                initial={{ x: '-120%' }}
                animate={{ x: '320%' }}
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.15 }}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Separador fase={fase} reducido={reducido} />
        {fase === 'exito' ? <Chulo reducido={reducido} /> : null}
      </motion.div>

      <input
        ref={inputRef}
        value={valor}
        onChange={cambiar}
        onFocus={(e) => {
          setEnfocado(true);
          const fin = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(fin, fin);
        }}
        onBlur={() => setEnfocado(false)}
        readOnly={!editable}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={largo}
        aria-label={etiqueta}
        spellCheck={false}
        // 16 px evita que iOS haga zoom al enfocar.
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-[16px] text-transparent caret-transparent opacity-0 outline-none"
      />
    </div>
  );
};

/**
 * El chulo se dibuja de un trazo, como a mano, y arranca antes de que el
 * círculo termine de cerrarse: si esperara, se leerían como dos animaciones.
 */
const Chulo: React.FC<{ reducido: boolean }> = ({ reducido }) => (
  <div className="absolute" style={{ ...circulo, zIndex: 5 }}>
    {reducido ? null : (
      <motion.span
        className="absolute inset-0 rounded-full border-2 border-[var(--fin-in)]"
        initial={{ scale: 1, opacity: 0 }}
        animate={{ scale: 1.45, opacity: [0, 0.45, 0] }}
        transition={{ delay: 0.5, duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      />
    )}
    <svg viewBox={`0 0 ${CIRCULO} ${CIRCULO}`} className="absolute inset-0 h-full w-full" fill="none">
      <motion.path
        d="M23.5 39.5 L33.5 49.5 L53 28.5"
        stroke="var(--fin-bg)"
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reducido ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={
          reducido
            ? { duration: 0 }
            : {
                pathLength: { delay: 0.26, duration: 0.46, ease: [0.45, 0, 0.15, 1] },
                // Con el trazo en cero, la punta redonda se vería como un punto suelto.
                opacity: { delay: 0.26, duration: 0.06 },
              }
        }
      />
    </svg>
  </div>
);

const Casilla: React.FC<{
  digito: string | undefined;
  activa: boolean;
  oscuro: boolean;
  oculto: boolean;
  reducido: boolean;
}> = ({ digito, activa, oscuro, oculto, reducido }) => (
  <motion.span
    className="relative flex h-9 w-9 shrink-0 items-center justify-center"
    animate={{ opacity: oculto ? 0 : 1, scale: oculto ? 0.6 : 1 }}
    transition={{ duration: reducido ? 0 : 0.14 }}
  >
    <AnimatePresence initial={false}>
      {activa ? (
        <motion.span
          key="activa"
          className="absolute inset-0 rounded-full bg-[var(--fin-bg)] shadow-[0_2px_8px_rgb(0_0_0/0.18)] ring-1 ring-[var(--fin-ink)]/15"
          initial={{ scale: reducido ? 1 : 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: reducido ? 1 : 0.4, opacity: 0 }}
          transition={{ duration: reducido ? 0 : 0.16 }}
        >
          <span className="absolute left-1/2 top-1/2 h-[18px] w-[2px] -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-[var(--fin-ink)]" />
        </motion.span>
      ) : null}
    </AnimatePresence>
    <AnimatePresence mode="popLayout" initial={false}>
      {digito ? (
        <motion.span
          key={digito}
          className={`relative text-[22px] font-semibold tabular-nums transition-colors duration-300 ${
            oscuro ? 'text-[var(--fin-bg)]' : 'text-[var(--fin-ink)]'
          }`}
          initial={reducido ? false : { y: -14, opacity: 0, scale: 0.6 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={reducido ? { opacity: 0 } : { y: 12, opacity: 0, scale: 0.8 }}
          transition={reducido ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 28 }}
        >
          {digito}
        </motion.span>
      ) : activa ? null : (
        <motion.span
          key="punto"
          className="h-[5px] w-[5px] rounded-full bg-[var(--fin-ink-ghost)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducido ? 0 : 0.12 }}
        />
      )}
    </AnimatePresence>
  </motion.span>
);

const Separador: React.FC<{ fase: FaseCodigo; reducido: boolean }> = ({ fase, reducido }) => {
  const centro = { left: ANCHO / 2, top: CAPSULA.arriba + CAPSULA.alto / 2 };
  const entrada = reducido ? false : { scale: 0, opacity: 0 };
  return (
    <div className="absolute" style={{ ...centro, zIndex: 4 }}>
      <AnimatePresence mode="wait" initial={false}>
        {fase === 'escribiendo' ? (
          <motion.span
            key="guion"
            className="absolute block h-[2px] w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--fin-ink-faint)]"
            initial={entrada}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ duration: reducido ? 0 : 0.15 }}
          />
        ) : fase === 'comprobando' ? (
          <motion.span
            key="punto"
            className="absolute block h-[6px] w-[6px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--fin-bg)]"
            initial={entrada}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ duration: reducido ? 0 : 0.15 }}
          />
        ) : fase === 'error' ? (
          <motion.span
            key="alerta"
            className="absolute -translate-x-1/2 -translate-y-1/2 text-[24px] font-black leading-none text-[var(--fin-out)]"
            initial={reducido ? false : { scale: 0, opacity: 0, rotate: -20 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={reducido ? { duration: 0 } : { type: 'spring', stiffness: 600, damping: 18 }}
          >
            !
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
};
