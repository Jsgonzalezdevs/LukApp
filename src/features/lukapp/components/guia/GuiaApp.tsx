import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { PasoGuia } from './pasos';

interface GuiaAppProps {
  pasos: PasoGuia[];
  /** Se llama al llegar al final o al saltar. En los dos casos se da por vista. */
  onCerrar: () => void;
  /** Por dónde sigue. Abrir una pantalla desde la guía la desmonta a la mitad. */
  pasoInicial?: number;
  onPaso?: (indice: number) => void;
}

interface Caja {
  top: number;
  left: number;
  width: number;
  height: number;
}

const ANCHO_GLOBO = 320;
/** Con el teléfono acostado sobra ancho y falta alto: el globo se acuesta también. */
const ANCHO_ACOSTADO = 560;
const ALTO_ACOSTADO = 480;
/** Lo que ocupa el dedo, que va entre el globo y lo que señala. */
const DEDO = 44;
/** Aire a cada lado del dedo. */
const SEPARACION = 8;
/** Debajo de esto no caben el dedo y el globo, así que van encima. */
const ESPACIO_MINIMO = 280;
/** Margen contra el canto de la pantalla. */
const MARGEN = 16;
/** Lo que se espera a que aparezca lo señalado antes de rendirse. */
const ESPERA_MS = 1200;

const igual = (a: Caja | null, b: Caja | null): boolean => {
  if (a === null || b === null) return a === b;
  return (
    Math.round(a.top) === Math.round(b.top) &&
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  );
};

const buscarAncla = (ancla: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-guia="${ancla}"]`);

const medir = (el: HTMLElement | null): Caja | null => {
  if (!el) return null;
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

/**
 * Los globos que explican la app señalando la app.
 *
 * Cada paso busca su elemento por `data-guia`, lo recorta del oscurecido, le
 * pone un dedo apuntándole y al lado una tarjeta. La guía no importa ni un
 * componente de las vistas que explica: el único acoplamiento es ese atributo,
 * así que se puede rehacer una pantalla entera sin tocar este archivo.
 *
 * NUNCA SALE UN GLOBO SIN SEÑALAR. Antes, si el ancla no aparecía, la tarjeta
 * se pintaba centrada con la idea de que el texto se sostenía solo. No se
 * sostenía: el saldo llevaba meses sin ancla y el micrófono se ocultaba al
 * abrir la guía, así que los dos primeros pasos hablaban de algo que no se veía
 * y nadie se enteró, porque nada fallaba. Ahora se espera un momento, se prueba
 * el respaldo y, si tampoco está, el paso se salta.
 */
export const GuiaApp: React.FC<GuiaAppProps> = ({ pasos, onCerrar, pasoInicial = 0, onPaso }) => {
  const quieto = useMovimientoReducido();
  const [indice, setIndice] = useState(() => Math.min(pasoInicial, pasos.length - 1));
  const [caja, setCaja] = useState<Caja | null>(null);
  const [tapado, setTapado] = useState(false);
  /** En qué paso se recurrió al respaldo. Guardar el paso evita tener que reiniciarlo. */
  const [respaldoEn, setRespaldoEn] = useState<number | null>(null);
  const botonRef = useRef<HTMLButtonElement>(null);

  const paso = pasos[indice];
  const ultimo = indice >= pasos.length - 1;
  const ancla = respaldoEn === indice && paso.respaldo ? paso.respaldo : paso.ancla;
  const visible = caja !== null && !tapado;

  const avanzar = useCallback(() => {
    if (ultimo) {
      onCerrar();
      return;
    }
    setIndice(indice + 1);
    onPaso?.(indice + 1);
  }, [indice, ultimo, onCerrar, onPaso]);

  /* LA MEDIDA
     Se remide en cada fotograma en vez de escuchar `scroll` y `resize`, y es a
     posta: el elemento señalado puede moverse por cosas que no emiten ningún
     evento —una lista que termina de cargar y empuja el saldo, el teclado del
     móvil, una animación de entrada— y con listeners el recorte se quedaba
     descolocado justo en esos casos. El coste real es una comparación de cuatro
     números por fotograma, porque `setCaja` devuelve el estado anterior cuando
     nada cambió y ahí React no vuelve a pintar. */
  useLayoutEffect(() => {
    let vivo = true;
    let id = 0;

    const aplicar = () => {
      const el = buscarAncla(ancla);
      const nueva = medir(el);
      setCaja((previa) => (igual(previa, nueva) ? previa : nueva));
      /* `inert` es como la app marca lo que quedó debajo de otra pantalla: al
         tocar el micrófono se abre el dictado encima. Ahí la guía se aparta y
         vuelve sola cuando esa pantalla se cierra. */
      setTapado(el?.closest('[inert]') != null);
    };

    /* La primera medida va aquí y no dentro del bucle: si se deja que la tome
       el primer fotograma, todo lo que retrase `requestAnimationFrame` —una
       pestaña en segundo plano, el ahorro de batería del teléfono— deja el
       primer pintado sin recorte. En `useLayoutEffect` la medida ocurre antes
       de pintar, así que el foco sale bien puesto desde el primer fotograma
       aunque el bucle tarde en arrancar. */
    aplicar();

    const vuelta = () => {
      if (!vivo) return;
      aplicar();
      id = requestAnimationFrame(vuelta);
    };

    id = requestAnimationFrame(vuelta);
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
    };
  }, [ancla]);

  /* Se espera antes de rendirse porque las vistas se descargan aparte: al
     entrar, lo señalado puede tardar un momento en existir. */
  useEffect(() => {
    if (caja !== null || tapado) return;
    const id = window.setTimeout(() => {
      if (paso.respaldo && respaldoEn !== indice) setRespaldoEn(indice);
      else avanzar();
    }, ESPERA_MS);
    return () => window.clearTimeout(id);
  }, [caja, tapado, paso.respaldo, respaldoEn, indice, avanzar]);

  /* Si lo señalado quedó fuera de la ventana se sube solo. Sin esto el primer
     paso apunta al saldo mientras la persona está a media pantalla de scroll y
     el recorte ilumina un trozo de nada. */
  useEffect(() => {
    if (!visible) return;
    const el = buscarAncla(ancla);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const fuera = r.top < 0 || r.bottom > window.innerHeight;
    if (fuera) el.scrollIntoView({ block: 'center', behavior: quieto ? 'auto' : 'smooth' });
  }, [ancla, visible, quieto]);

  useEffect(() => {
    if (visible) botonRef.current?.focus({ preventScroll: true });
  }, [indice, visible]);

  /* Tocar lo iluminado cuenta como haberlo entendido: el dedo invita a tocar, y
     quien le hace caso no debería volver a encontrarse el mismo globo. El toque
     sigue su camino, así que además hace lo que hace siempre. */
  useEffect(() => {
    if (!visible) return;
    const alTocar = (e: MouseEvent) => {
      if (e.target instanceof Node && buscarAncla(ancla)?.contains(e.target)) avanzar();
    };
    document.addEventListener('click', alTocar, true);
    return () => document.removeEventListener('click', alTocar, true);
  }, [ancla, visible, avanzar]);

  useEffect(() => {
    if (!visible) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCerrar();
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [visible, onCerrar]);

  if (caja === null || tapado) return null;

  const aire = paso.aire ?? 8;
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const acostado = vh < ALTO_ACOSTADO;
  const ancho = Math.min(acostado ? ANCHO_ACOSTADO : ANCHO_GLOBO, vw - MARGEN * 2);
  const recorte = {
    top: caja.top - aire,
    left: caja.left - aire,
    width: caja.width + aire * 2,
    height: caja.height + aire * 2,
  };

  /* El globo se coloca con `top` si va debajo y con `bottom` si va encima, y
     nunca con las dos. Así no hace falta medir su altura para saber dónde
     empieza: puesto por abajo, crece hacia arriba solo. Medirla obligaría a
     pintarlo antes de saber dónde ponerlo, y eso se ve como un salto.

     Si no cabe holgado en ningún lado, va donde haya más. */
  const espacioArriba = recorte.top;
  const espacioAbajo = vh - (recorte.top + recorte.height);
  const debajo = espacioAbajo > ESPACIO_MINIMO || espacioAbajo > espacioArriba;
  const centro = caja.left + caja.width / 2;
  const separar = (distancia: number): React.CSSProperties =>
    debajo
      ? { top: recorte.top + recorte.height + distancia }
      : { bottom: vh - recorte.top + distancia };

  /* `x`/`y` y no `transform: 'translate(...)'`: en cuanto se anima `scale` en
     el mismo `motion.div`, Framer Motion toma el control completo de la
     propiedad `transform` y descarta cualquier valor puesto a mano en
     `style.transform`. Con eso el centrado desaparecía y la tarjeta quedaba
     con su borde izquierdo —no su centro— donde debía estar el centro,
     empujada hacia la derecha y cortada contra el canto de la pantalla.
     `x`/`y` sí son motion values: Framer los combina con el resto en vez de
     pisarlos. */
  const estiloGlobo = {
    left: Math.max(MARGEN + ancho / 2, Math.min(centro, vw - MARGEN - ancho / 2)),
    x: '-50%',
    width: ancho,
    ...separar(SEPARACION * 2 + DEDO),
  };

  const tramo = caja.width * 0.4;
  const vaivenDedo = paso.recorrer
    ? { x: [-tramo, tramo] }
    : { y: debajo ? [SEPARACION, 0] : [-SEPARACION, 0] };

  /* Las cuatro tiras que rodean el recorte sin taparlo.
     Antes el bloqueador era un solo div de pantalla completa: paraba clics
     en toda la app, incluido el propio elemento resaltado, así que la guía
     lo señalaba pero tocarlo no hacía nada — no se podía probar el
     micrófono, ni ningún otro control, mientras la guía lo explicaba. Cuatro
     tiras alrededor del hueco dejan pasar el clic justo ahí y lo siguen
     parando en cualquier otro lado. */
  const bloqueador = 'fixed z-[60]';
  const alBloquear = (e: React.MouseEvent) => e.stopPropagation();
  const franja = { top: Math.max(0, recorte.top), height: recorte.height };

  return (
    <>
      <div
        className={bloqueador}
        style={{ top: 0, left: 0, right: 0, height: Math.max(0, recorte.top) }}
        onClick={alBloquear}
        aria-hidden
      />
      <div
        className={bloqueador}
        style={{ top: recorte.top + recorte.height, left: 0, right: 0, bottom: 0 }}
        onClick={alBloquear}
        aria-hidden
      />
      <div
        className={bloqueador}
        style={{ ...franja, left: 0, width: Math.max(0, recorte.left) }}
        onClick={alBloquear}
        aria-hidden
      />
      <div
        className={bloqueador}
        style={{ ...franja, left: recorte.left + recorte.width, right: 0 }}
        onClick={alBloquear}
        aria-hidden
      />
      {paso.soloMirar ? (
        <div
          className={bloqueador}
          style={{ ...franja, left: recorte.left, width: recorte.width }}
          onClick={(e) => {
            e.stopPropagation();
            avanzar();
          }}
          aria-hidden
        />
      ) : null}

      <motion.div
        className="pointer-events-none fixed z-[61]"
        aria-hidden
        initial={false}
        animate={recorte}
        transition={quieto ? { duration: 0 } : { duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        style={{
          borderRadius: paso.radio ?? 12,
          /* El anillo va en blanco y no en color de acento: el velo es siempre
             oscuro en los dos temas, así que un borde claro se ve en ambos,
             mientras que el acento se vuelve tinta negra sobre negro en cuanto
             el tema es claro. */
          boxShadow: '0 0 0 3px rgba(255,255,255,0.95), 0 0 0 9999px rgba(12,10,9,0.72)',
        }}
      >
        <span className="fin-guia-pulso absolute inset-0" style={{ borderRadius: 'inherit' }} />
      </motion.div>

      <motion.div
        key={`dedo-${indice}`}
        className="pointer-events-none fixed z-[62] flex items-center justify-center text-[40px] leading-none"
        style={{ left: centro - DEDO / 2, width: DEDO, height: DEDO, ...separar(SEPARACION) }}
        animate={quieto ? undefined : vaivenDedo}
        transition={{
          duration: paso.recorrer ? 1.8 : 0.5,
          repeat: Infinity,
          repeatType: 'mirror',
          ease: 'easeInOut',
        }}
        aria-hidden
      >
        {debajo ? '👆' : '👇'}
      </motion.div>

      <motion.div
        key={indice}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guia-titulo"
        aria-describedby="guia-texto"
        className={`fixed z-[62] rounded-[var(--fin-r-card)] bg-[var(--fin-guia-card)] shadow-[0_20px_60px_rgb(0_0_0/0.35)] ${acostado ? 'flex items-center justify-between gap-4 px-4 py-3' : 'p-5'}`}
        style={estiloGlobo}
        initial={quieto ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center gap-3">
          <span className="text-[34px] leading-none" aria-hidden>{paso.emoji}</span>
          <div className="min-w-0">
            <h2
              id="guia-titulo"
              className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[var(--fin-ink)]"
            >
              {paso.titulo}
            </h2>
            <p id="guia-texto" className="mt-1 text-[16px] leading-snug text-[var(--fin-ink-soft)]">{paso.texto}</p>
          </div>
        </div>

        <div className={`flex items-center justify-between gap-3 ${acostado ? 'shrink-0' : 'mt-4'}`}>
          <div className="flex gap-1.5" aria-hidden>
            {pasos.length > 1 && !acostado ? pasos.map((p, i) => (
              <span
                key={p.ancla}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: i === indice ? 16 : 6,
                  background: i === indice ? 'var(--fin-ink)' : 'var(--fin-ink-ghost)',
                }}
              />
            )) : null}
          </div>

          <div className="flex items-center gap-1">
            {!ultimo ? (
              <button
                type="button"
                onClick={onCerrar}
                className="min-h-11 rounded-[var(--fin-r-pill)] px-3 text-[15px] font-semibold text-[var(--fin-ink-faint)] transition-colors hover:bg-[var(--fin-soft)] hover:text-[var(--fin-ink)]"
              >
                Saltar
              </button>
            ) : null}
            <button
              ref={botonRef}
              type="button"
              onClick={avanzar}
              className="min-h-11 rounded-[var(--fin-r-pill)] bg-[var(--fin-accent)] px-5 text-[16px] font-semibold text-[var(--fin-on-accent)] transition-transform active:scale-95"
            >
              {ultimo ? 'Listo' : 'Siguiente'}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
};
