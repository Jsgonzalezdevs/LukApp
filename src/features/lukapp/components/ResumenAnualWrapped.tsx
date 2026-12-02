import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type Variants } from 'framer-motion';
import { Pause, Play, Share2, X } from 'lucide-react';
import type { TarjetaAnual } from '../lib/resumenAnio';
import { dibujarImagenCierre, LINK_LUKAPP } from '../lib/imagenWrapped';
import { formatCop } from '../lib/formatCop';
import { dayLabel, monthKeyLabel, monthKeyShort } from '../lib/localDate';
import { useCatalogo } from '../catalogoContexto';
import { useBloqueoScroll } from '../data/useBloqueoScroll';
import { useMovimientoReducido } from '../lib/useMovimientoReducido';

interface Props {
  tarjetas: readonly TarjetaAnual[];
  onCerrar: () => void;
}

/** Cuánto dura cada tarjeta antes de pasar sola, como en las historias. */
const DURACION_TARJETA_MS = 7000;

const VERDE = '#b6f246';
const ROJO = '#ff5c92';

/**
 * Cada tarjeta tiene su propio fondo: dos o tres colores que se mueven
 * despacio. Es lo que hace que se sienta "Wrapped" y no un reporte: el cambio
 * de color marca que pasaste a otro capítulo antes de leer nada.
 */
const FONDOS: Record<TarjetaAnual['tipo'], [string, string, string]> = {
  intro: ['#2b0a5e', '#7c3aed', '#ec4899'],
  movimientos: ['#04293a', '#0ea5e9', '#22d3ee'],
  totales: ['#0b1a0b', '#15803d', '#b6f246'],
  topCategorias: ['#3b0764', '#a21caf', '#f472b6'],
  meses: ['#0c0a3e', '#4338ca', '#38bdf8'],
  gastoMasGrande: ['#450a0a', '#e11d48', '#fb923c'],
  diaFavorito: ['#1e1b4b', '#f59e0b', '#ef4444'],
  racha: ['#052e16', '#16a34a', '#facc15'],
  personalidad: ['#1a0533', '#9333ea', '#fde047'],
  cierre: ['#0b0b12', '#6d28d9', '#db2777'],
};

const contenedor: Variants = {
  oculto: {},
  visible: { transition: { staggerChildren: 0.28, delayChildren: 0.15 } },
};
const pieza: Variants = {
  oculto: { opacity: 0, y: 28, filter: 'blur(6px)' },
  visible: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { type: 'spring', stiffness: 120, damping: 16 } },
};

const Fondo: React.FC<{ colores: [string, string, string]; quieto: boolean }> = ({ colores, quieto }) => {
  const [base, a, b] = colores;
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      style={{ backgroundColor: base }}
      aria-hidden="true"
    >
      <motion.div
        className="absolute -left-1/4 -top-1/4 h-[80vmax] w-[80vmax] rounded-full opacity-70 blur-3xl"
        style={{ background: `radial-gradient(circle, ${a} 0%, transparent 65%)` }}
        animate={quieto ? undefined : { x: ['0%', '25%', '-5%', '0%'], y: ['0%', '15%', '30%', '0%'] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -bottom-1/4 -right-1/4 h-[70vmax] w-[70vmax] rounded-full opacity-60 blur-3xl"
        style={{ background: `radial-gradient(circle, ${b} 0%, transparent 65%)` }}
        animate={quieto ? undefined : { x: ['0%', '-30%', '5%', '0%'], y: ['0%', '-20%', '-35%', '0%'] }}
        transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.div>
  );
};

const Linea: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <motion.div variants={pieza} className={className}>
    {children}
  </motion.div>
);

/**
 * La cifra grande entra de golpe, con rebote: no se "cuenta" desde cero
 * porque, como en `AnimatedNumber`, no se muestran cifras que nunca existieron.
 */
const CifraGigante: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = '#fff' }) => (
  <motion.p
    variants={{
      oculto: { opacity: 0, scale: 0.5, filter: 'blur(12px)' },
      visible: { opacity: 1, scale: 1, filter: 'blur(0px)', transition: { type: 'spring', stiffness: 160, damping: 12 } },
    }}
    className="tabular-nums font-black leading-none"
    style={{ fontSize: 'clamp(2.25rem, 13vw, 5rem)', letterSpacing: '-0.03em', overflowWrap: 'anywhere', color }}
  >
    {children}
  </motion.p>
);

const Etiqueta: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Linea className="text-[15px] font-bold uppercase tracking-[0.18em] text-white/70">{children}</Linea>
);

const Titulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Linea className="text-[30px] font-black leading-tight text-white sm:text-[38px]">{children}</Linea>
);

const Detalle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Linea className="max-w-sm text-[17px] leading-relaxed text-white/80">{children}</Linea>
);

const Luki: React.FC<{ pose: string; quieto: boolean }> = ({ pose, quieto }) => (
  <motion.img
    variants={pieza}
    src={`/brand/luki-${pose}.webp`}
    alt=""
    aria-hidden="true"
    className="h-36 w-36 object-contain drop-shadow-2xl"
    animate={quieto ? undefined : { y: [0, -10, 0], rotate: [0, -3, 3, 0] }}
    transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
  />
);

const Barra: React.FC<{ pct: number; color: string; indice: number; vertical?: boolean }> = ({
  pct,
  color,
  indice,
  vertical = false,
}) => (
  <motion.span
    className="block rounded-full"
    style={{
      backgroundColor: color,
      transformOrigin: vertical ? 'bottom' : 'left',
      ...(vertical ? { height: `${Math.max(pct, 3)}%`, width: '100%' } : { width: `${Math.max(pct, 3)}%`, height: '100%' }),
    }}
    initial={vertical ? { scaleY: 0 } : { scaleX: 0 }}
    animate={vertical ? { scaleY: 1 } : { scaleX: 1 }}
    transition={{ delay: 0.6 + indice * 0.12, type: 'spring', stiffness: 70, damping: 14 }}
  />
);

const Contenido: React.FC<{
  tarjeta: TarjetaAnual;
  nombreDe: (c: string) => string;
  colorDe: (c: string) => string;
  quieto: boolean;
}> = ({ tarjeta, nombreDe, colorDe, quieto }) => {
  switch (tarjeta.tipo) {
    case 'intro':
      return (
        <>
          <Luki pose="saltando-transparente" quieto={quieto} />
          <Etiqueta>LukApp Wrapped</Etiqueta>
          <CifraGigante>{tarjeta.anio}</CifraGigante>
          <Detalle>Tu año, tu plata. Veamos qué historia contaron tus números.</Detalle>
        </>
      );

    case 'movimientos':
      return (
        <>
          <Etiqueta>Este año anotaste</Etiqueta>
          <CifraGigante>{tarjeta.total.toLocaleString('es-CO')}</CifraGigante>
          <Titulo>movimientos</Titulo>
          <Detalle>
            Abriste tus cuentas {tarjeta.diasActivos} de {tarjeta.diasDelAnio} días. Constancia de la buena. 💪
          </Detalle>
        </>
      );

    case 'totales':
      return (
        <>
          <Etiqueta>Tu año en plata</Etiqueta>
          <Linea className="text-[17px] font-semibold text-white/80">Entró</Linea>
          <CifraGigante color={VERDE}>{formatCop(tarjeta.totals.ingresos)}</CifraGigante>
          <Linea className="mt-2 text-[17px] font-semibold text-white/80">Salió</Linea>
          <CifraGigante color={ROJO}>{formatCop(tarjeta.totals.gastos)}</CifraGigante>
          <Detalle>
            {tarjeta.totals.balance >= 0
              ? `Te quedaron ${formatCop(tarjeta.totals.balance)} 🎉`
              : `Te faltaron ${formatCop(Math.abs(tarjeta.totals.balance))}. Pasa en las mejores familias.`}
          </Detalle>
        </>
      );

    case 'topCategorias': {
      const max = tarjeta.slices[0]?.total ?? 1;
      return (
        <>
          <Etiqueta>Tu top {tarjeta.slices.length} del año</Etiqueta>
          <Titulo>En esto se te fue la plata</Titulo>
          <motion.ol variants={pieza} className="mt-2 flex w-full max-w-sm flex-col gap-3 text-left">
            {tarjeta.slices.map((s, i) => (
              <li key={s.category} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3 text-white">
                  <span className="truncate text-[17px] font-bold">
                    <span className="mr-2 text-white/50">{i + 1}</span>
                    {nombreDe(s.category)}
                  </span>
                  <span className="shrink-0 text-[15px] tabular-nums text-white/80">{formatCop(s.total)}</span>
                </div>
                <span className="block h-3 w-full rounded-full bg-white/10">
                  <Barra pct={(s.total / max) * 100} color={colorDe(s.category)} indice={i} />
                </span>
              </li>
            ))}
          </motion.ol>
        </>
      );
    }

    case 'meses': {
      const max = Math.max(...tarjeta.serie.map((p) => p.gastos), 1);
      return (
        <>
          <Etiqueta>Mes a mes</Etiqueta>
          <Titulo>
            <span className="capitalize">{monthKeyLabel(tarjeta.masCaro.mes).split(' ')[0]}</span> fue tu mes más gastador
          </Titulo>
          <motion.div variants={pieza} className="mt-2 flex h-40 w-full max-w-sm items-end gap-1.5">
            {tarjeta.serie.map((p, i) => (
              <div key={p.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <Barra
                  vertical
                  pct={(p.gastos / max) * 100}
                  indice={i}
                  color={p.month === tarjeta.masCaro.mes ? ROJO : p.month === tarjeta.masTranquilo?.mes ? VERDE : 'rgb(255 255 255 / 0.45)'}
                />
                <span className="text-[11px] font-semibold uppercase text-white/60">{monthKeyShort(p.month).slice(0, 1)}</span>
              </div>
            ))}
          </motion.div>
          <Detalle>
            Ese mes salieron {formatCop(tarjeta.masCaro.cop)}.
            {tarjeta.masTranquilo
              ? ` El más tranquilo fue ${monthKeyLabel(tarjeta.masTranquilo.mes).split(' ')[0]}, con ${formatCop(tarjeta.masTranquilo.cop)}.`
              : ''}
          </Detalle>
        </>
      );
    }

    case 'gastoMasGrande':
      return (
        <>
          <Etiqueta>El gasto que más dolió</Etiqueta>
          <CifraGigante>{formatCop(tarjeta.tx.amountCop)}</CifraGigante>
          {tarjeta.tx.description ? <Titulo>{tarjeta.tx.description}</Titulo> : null}
          <Detalle>
            {nombreDe(tarjeta.tx.category)} · {dayLabel(tarjeta.tx.occurredOn)} 😮‍💨
          </Detalle>
        </>
      );

    case 'diaFavorito':
      return (
        <>
          <Etiqueta>Tu día de gastar</Etiqueta>
          <Linea className="text-[20px] font-semibold text-white/80">Los</Linea>
          <CifraGigante>{tarjeta.dia}</CifraGigante>
          <Detalle>
            Ahí se fue el {tarjeta.pct}% de tus gastos del año ({formatCop(tarjeta.cop)}). Ojo con ese día. 👀
          </Detalle>
        </>
      );

    case 'racha':
      return (
        <>
          <Etiqueta>Tu racha más larga</Etiqueta>
          <CifraGigante color={VERDE}>{tarjeta.dias}</CifraGigante>
          <Titulo>{tarjeta.dias === 1 ? 'día' : 'días'} seguidos sin gastar</Titulo>
          <Detalle>{tarjeta.dias >= 7 ? 'Modo monje desbloqueado. 🧘' : 'El próximo año vamos por más. 🔥'}</Detalle>
        </>
      );

    case 'personalidad':
      return (
        <>
          <Luki pose="idea" quieto={quieto} />
          <Etiqueta>Tu personalidad financiera es</Etiqueta>
          <motion.p
            variants={{
              oculto: { opacity: 0, scale: 2, rotate: -8 },
              visible: { opacity: 1, scale: 1, rotate: 0, transition: { type: 'spring', stiffness: 200, damping: 10, delay: 0.3 } },
            }}
            className="font-black leading-none text-[#fde047]"
            style={{ fontSize: 'clamp(2.25rem, 12vw, 4.5rem)', letterSpacing: '-0.03em' }}
          >
            {tarjeta.personalidad.nombre}
          </motion.p>
          <Detalle>{tarjeta.personalidad.descripcion}</Detalle>
        </>
      );

    case 'cierre':
      return (
        <>
          <Etiqueta>Tu {tarjeta.anio} en LukApp</Etiqueta>
          <motion.div
            variants={pieza}
            className="w-full max-w-sm rounded-3xl border border-white/15 bg-white/10 p-6 text-left text-white shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center gap-3">
              <img src="/brand/luki-bailando.webp" alt="" aria-hidden="true" className="h-14 w-14 object-contain" />
              <div>
                <p className="text-[13px] uppercase tracking-widest text-white/60">Soy</p>
                <p className="text-[22px] font-black text-[#fde047]">{tarjeta.personalidad.nombre}</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[13px] text-white/60">Entró</dt>
                <dd className="text-[17px] font-bold tabular-nums" style={{ color: VERDE }}>{formatCop(tarjeta.totals.ingresos)}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-white/60">Salió</dt>
                <dd className="text-[17px] font-bold tabular-nums" style={{ color: ROJO }}>{formatCop(tarjeta.totals.gastos)}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-white/60">Balance</dt>
                <dd className="text-[17px] font-bold tabular-nums">{formatCop(tarjeta.totals.balance)}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-white/60">Categoría top</dt>
                <dd className="truncate text-[17px] font-bold">{tarjeta.categoriaTop ? nombreDe(tarjeta.categoriaTop) : '—'}</dd>
              </div>
            </dl>
          </motion.div>
          <Detalle>¡Gracias por un año más llevando tus cuentas! Nos vemos en {tarjeta.anio + 1}. 🦦</Detalle>
        </>
      );

    default:
      return null;
  }
};

/**
 * El año entero como historia, al estilo Spotify Wrapped: avanza sola,
 * se pausa dejando el dedo puesto (o con el botón), y un toque a la izquierda
 * retrocede. Con "reducir movimiento" no avanza sola ni mueve el fondo.
 */
export const ResumenAnualWrapped: React.FC<Props> = ({ tarjetas, onCerrar }) => {
  const quieto = useMovimientoReducido();
  const [indice, setIndice] = useState(0);
  const [pausado, setPausado] = useState(quieto);
  const [sostenido, setSostenido] = useState(false);
  const [compartido, setCompartido] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  useBloqueoScroll(tarjetas.length > 0);
  const catalogo = useCatalogo();
  const raiz = useRef<HTMLDivElement>(null);
  const inicioPresion = useRef(0);

  useEffect(() => {
    raiz.current?.focus();
  }, []);

  const ultima = tarjetas.length - 1;
  const esUltima = indice >= ultima;
  const corriendo = !pausado && !sostenido && !esUltima;

  const irA = useCallback(
    (i: number) => {
      setIndice(Math.max(0, Math.min(i, ultima)));
      setProgreso(0);
    },
    [ultima],
  );

  // Un solo reloj por tarjeta: guarda cuánto lleva, así pausar y seguir no
  // reinicia la barra.
  useEffect(() => {
    if (!corriendo) return;
    let previo = performance.now();
    let cuadro = 0;
    const tic = (ahora: number) => {
      const delta = ahora - previo;
      previo = ahora;
      setProgreso((p) => {
        const nuevo = p + delta / DURACION_TARJETA_MS;
        return nuevo >= 1 ? 1 : nuevo;
      });
      cuadro = requestAnimationFrame(tic);
    };
    cuadro = requestAnimationFrame(tic);
    return () => cancelAnimationFrame(cuadro);
  }, [corriendo, indice]);

  useEffect(() => {
    if (progreso >= 1 && !esUltima) irA(indice + 1);
  }, [progreso, esUltima, indice, irA]);

  const actual = tarjetas[indice];
  if (!actual) return null;

  const alSoltar = (e: React.PointerEvent<HTMLDivElement>) => {
    setSostenido(false);
    // Una presión larga solo pausa: no debe además avanzar al soltar.
    if (performance.now() - inicioPresion.current > 300) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const relativo = width > 0 ? (e.clientX - left) / width : 1;
    if (relativo < 0.3) irA(indice - 1);
    else irA(indice + 1);
  };

  /**
   * Comparte la última tarjeta como imagen (para subirla de estado) y el link
   * de LukApp como texto, que es lo que llega escrito si se manda a un chat.
   * Donde el navegador no deja compartir archivos, la imagen se descarga y el
   * link queda copiado.
   */
  const compartir = async () => {
    if (preparando) return;
    const cierre = tarjetas.find((t): t is Extract<TarjetaAnual, { tipo: 'cierre' }> => t.tipo === 'cierre');
    if (!cierre) return;
    setPreparando(true);
    const blob = await dibujarImagenCierre(cierre, cierre.categoriaTop ? catalogo.de(cierre.categoriaTop).nombre : null);
    setPreparando(false);
    const texto = `Mi ${cierre.anio} en LukApp ✨ Haz el tuyo: ${LINK_LUKAPP}`;

    if (blob) {
      const archivo = new File([blob], `lukapp-wrapped-${cierre.anio}.jpg`, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [archivo] })) {
        try {
          await navigator.share({ files: [archivo], text: texto });
        } catch {
          // Cancelado por la persona: nada que decir.
        }
        return;
      }
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = archivo.name;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    try {
      await navigator.clipboard.writeText(texto);
      setCompartido(true);
      setTimeout(() => setCompartido(false), 2500);
    } catch {
      // Sin portapapeles no hay más que ofrecer.
    }
  };

  return createPortal(
    <motion.div
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex select-none flex-col overflow-hidden bg-[#0b0b12]"
      role="dialog"
      aria-modal="true"
      aria-label="Tu año en LukApp"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') irA(indice + 1);
        else if (e.key === 'ArrowLeft') irA(indice - 1);
        else if (e.key === ' ') setPausado((p) => !p);
        else if (e.key === 'Escape') onCerrar();
      }}
      tabIndex={-1}
      ref={raiz}
    >
      <AnimatePresence>
        <Fondo key={actual.tipo + indice} colores={FONDOS[actual.tipo]} quieto={quieto} />
      </AnimatePresence>

      <div className="relative z-10 flex items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="flex flex-1 gap-1.5" aria-label={`Tarjeta ${indice + 1} de ${tarjetas.length}`}>
          {tarjetas.map((_, i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              <span
                className="block h-full rounded-full bg-white"
                style={{ width: `${i < indice ? 100 : i === indice ? (esUltima ? 100 : progreso * 100) : 0}%` }}
              />
            </span>
          ))}
        </div>
        {!esUltima ? (
          <button
            type="button"
            onClick={() => setPausado((p) => !p)}
            aria-label={pausado ? 'Seguir' : 'Pausar'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
          >
            {pausado ? <Play className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> : <Pause className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
        >
          <X className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>

      <div
        className="relative z-10 min-h-0 flex-1"
        onPointerDown={() => {
          inicioPresion.current = performance.now();
          setSostenido(true);
        }}
        onPointerUp={alSoltar}
        onPointerLeave={() => setSostenido(false)}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={indice}
            variants={contenedor}
            initial="oculto"
            animate="visible"
            exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.2 } }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto overflow-x-hidden px-8 py-6 text-center"
          >
            <Contenido
              tarjeta={actual}
              nombreDe={(c) => catalogo.de(c).nombre}
              colorDe={(c) => catalogo.de(c).color}
              quieto={quieto}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {esUltima ? (
        <div className="relative z-10 flex gap-3 px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-2">
          <button
            type="button"
            onClick={() => void compartir()}
            className="flex flex-1 items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-white px-4 py-4 text-[17px] font-semibold text-black"
          >
            <Share2 className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            {preparando ? 'Preparando…' : compartido ? 'Imagen guardada y link copiado' : 'Compartir mi año'}
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="flex items-center justify-center rounded-[var(--fin-r-control)] bg-white/15 px-5 py-4 text-[17px] font-semibold text-white"
          >
            Cerrar
          </button>
        </div>
      ) : null}
    </motion.div>,
    document.body,
  );
};
