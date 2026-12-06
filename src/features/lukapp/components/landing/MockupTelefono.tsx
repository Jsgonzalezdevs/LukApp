import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, ChevronDown, Keyboard, Mic, Search, Square } from 'lucide-react';
import { TransactionList } from '../TransactionList';
import { IconoSimbolo } from '../IconoSimbolo';
import { CATALOGO_BASE } from '../../categorias';
import { SECTIONS } from '../../sections';
import { formatCop, formatMontoCompacto } from '../../lib/formatCop';
import { monthKeyLabel } from '../../lib/localDate';
import { BarraEstado } from './BarraEstado';
import { CifraViva } from './CifraViva';
import { useEnPantalla, useTecleo } from './ganchos';
import {
  GASTOS_INICIALES,
  GUION,
  INGRESOS_INICIALES,
  MES_ACTUAL,
  MOVIMIENTOS_BASE,
  SALDO_INICIAL,
  movimientoDelPaso,
} from './guionDemo';

const MS_POR_LETRA = 45;

/**
 * Los tiempos de la cadena. La versión anterior no tenía ninguno: `setPaso`
 * cambiaba la fila, el saldo, los totales y el texto de la barra en un solo
 * commit, así que React lo pintaba todo en el mismo fotograma. La pantalla
 * pasaba del estado A al estado B sin nada en medio — no era que el número
 * fuera rápido, es que no había secuencia que leer. Eso era lo brusco.
 *
 * Ahora son tres tiempos, y el orden importa porque es el orden en que el ojo
 * tiene que ir: primero se entiende lo dicho, después se anota, y solo entonces
 * se mueve la plata.
 */
const MS_ANTES_DE_RECONOCER = 260;
const MS_RECONOCIDO = 620;
const MS_TRAS_APLICAR = 1500;
const MS_ANTES_DE_REINICIAR = 2400;
/** Lo que dura el desvanecido del mes antes de volver a empezar. */
const MS_REINICIANDO = 460;

/** La separación entre días de `TransactionList` (su `gap-6`). Un día nuevo
 * la abre poco a poco junto con su altura; si no, el de abajo saltaba 24px. */
const HUECO_ENTRE_DIAS = 24;
/** Días seguidos que muestra la pastilla de racha: un hábito ya en marcha. */
const RACHA_DEMO = 12;

type Fase = 'tecleando' | 'reconocido' | 'aplicado' | 'reiniciando' | 'reapareciendo';

/**
 * El teléfono de la portada.
 *
 * La pantalla de adentro copia el Inicio de la app pieza por pieza: la
 * cabecera con el mes y la racha, «Dinero disponible», la pastilla de gastos e
 * ingresos, «Movimientos», la barra flotante de anotar y la barra de pestañas.
 * Las clases son las mismas de `InicioView`, `BotonAnotar` y `LukAppShell`, y
 * la lista es el mismo `TransactionList` —fuera de su provider cae en
 * `CATALOGO_BASE`, que es justo para lo que ese default existe—. Si el Inicio
 * cambia, este archivo es el que hay que poner al día.
 *
 * Lo que sí es de la portada son los tokens: `lukapp.css` no se carga aquí, y
 * cargarlo entero por un mockup traería la hoja completa de la app. En su lugar
 * `.telefono-pantalla` declara los `--fin-*` que estas piezas usan, con los
 * mismos valores de la app en claro y en oscuro.
 */
export const MockupTelefono: React.FC = () => {
  const quieto = useMovimientoReducido();
  const { ref, enVista } = useEnPantalla<HTMLDivElement>(0.25);

  const [paso, setPaso] = useState(0);
  const [fase, setFase] = useState<Fase>('tecleando');
  const completo = paso >= GUION.length;
  const pasoActual = GUION[Math.min(paso, GUION.length - 1)];

  /* Con la pestaña de fondo no hay nada que animar y sí batería que gastar. Y
     al volver, el visitante caía en mitad del guion sin haber visto entrar un
     solo movimiento. */
  const [pestanaViva, setPestanaViva] = useState(true);
  useEffect(() => {
    const alCambiar = () => setPestanaViva(document.visibilityState === 'visible');
    alCambiar();
    document.addEventListener('visibilitychange', alCambiar);
    return () => document.removeEventListener('visibilitychange', alCambiar);
  }, []);

  const corriendo = enVista && pestanaViva && !quieto;

  /* Con movimiento reducido se enseña el mes ya lleno y quieto. */
  const aplicados = quieto
    ? GUION.length
    : Math.min(paso + (fase === 'aplicado' || fase === 'reiniciando' ? 1 : 0), GUION.length);

  const reiniciando = fase === 'reiniciando';
  /* Las cifras no cuentan ni al apagarse ni al volver a cero. */
  const cifrasQuietas = reiniciando || fase === 'reapareciendo';

  /* El tecleo solo corre en su fase. Antes corría siempre, y como cambia estado
     cada 45ms re-renderizaba el teléfono entero 22 veces por segundo justo
     durante el segundo en que el número tenía que estar interpolando. */
  const { visible, listo } = useTecleo(
    completo ? '' : pasoActual.frase,
    corriendo && !completo && fase === 'tecleando',
    MS_POR_LETRA,
  );

  /* La máquina de estados del bucle. Cada fase agenda la siguiente. */
  useEffect(() => {
    if (!corriendo) return;

    /* El reinicio en dos tiempos. Antes el mes entero desaparecía en un
       fotograma y el saldo desandaba dos millones y medio contando hacia atrás:
       eso no se lee como "vuelve a empezar", se lee como que algo se rompió.
       Ahora el mes se desvanece primero y las cifras vuelven de un salto, sin
       contar, mientras la pantalla está en transición. */
    if (fase === 'reiniciando') {
      const id = setTimeout(() => {
        setPaso(0);
        setFase('reapareciendo');
      }, MS_REINICIANDO);
      return () => clearTimeout(id);
    }

    /* El mes vuelve a cero con la pantalla todavía apagada, y las cifras saltan
       en vez de contar. Sin este respiro los valores cambiaban ya con la
       pantalla encendida y se veía el saldo desandar dos millones. */
    if (fase === 'reapareciendo') {
      const id = setTimeout(() => setFase('tecleando'), 90);
      return () => clearTimeout(id);
    }

    if (completo) {
      const id = setTimeout(() => setFase('reiniciando'), MS_ANTES_DE_REINICIAR);
      return () => clearTimeout(id);
    }

    if (fase === 'tecleando') {
      if (!listo) return;
      const id = setTimeout(() => setFase('reconocido'), MS_ANTES_DE_RECONOCER);
      return () => clearTimeout(id);
    }

    if (fase === 'reconocido') {
      const id = setTimeout(() => setFase('aplicado'), MS_RECONOCIDO);
      return () => clearTimeout(id);
    }

    const id = setTimeout(() => {
      setPaso((n) => n + 1);
      setFase('tecleando');
    }, MS_TRAS_APLICAR);
    return () => clearTimeout(id);
  }, [corriendo, completo, fase, listo]);

  const nuevos = GUION.slice(0, aplicados).map(movimientoDelPaso);
  const movimientos = [...nuevos, ...MOVIMIENTOS_BASE];

  const suma = (f: (t: (typeof nuevos)[number]) => number) => nuevos.reduce((s, t) => s + f(t), 0);
  const saldo = SALDO_INICIAL + suma((t) => (t.kind === 'ingreso' ? t.amountCop : -t.amountCop));
  const gastos = GASTOS_INICIALES + suma((t) => (t.kind === 'gasto' ? t.amountCop : 0));
  const ingresos = INGRESOS_INICIALES + suma((t) => (t.kind === 'ingreso' ? t.amountCop : 0));

  /* LA ENTRADA DE LA FILA
     La altura va de 0 a su tamaño para que la lista de abajo se aparte
     deslizándose, en vez de saltar 72px en un fotograma.

     Se anima con la Web Animations API y sin `fill`: al terminar, o si se
     corta a medias, el nodo vuelve solo a su altura natural. Antes framer
     dejaba la altura escrita en el estilo y la limpiaba en un `.then`; cuando
     esa limpieza no llegaba, el día se quedaba clavado en 102px y sus filas se
     pintaban encima de las de «Ayer». Además esas alturas eran constantes a
     mano (75 y 102) que ya no coincidían con la fila real (72). */
  const listaRef = useRef<HTMLDivElement>(null);
  const gruposPrevios = useRef(0);

  useLayoutEffect(() => {
    const cont = listaRef.current;
    if (!cont) return;

    const grupos = cont.querySelectorAll('section').length;
    const nacioGrupo = grupos > gruposPrevios.current;
    gruposPrevios.current = grupos;

    if (quieto || aplicados === 0) return;

    /* Si el movimiento estrena día, lo que entra es la sección con su cabecera;
       si no, la primera fila. Animar la fila cuando acaba de nacer el grupo
       dejaría la cabecera "Hoy" apareciendo de golpe encima. */
    const nodo = nacioGrupo
      ? cont.querySelector('section')
      : cont.querySelector('section')?.querySelector('li');
    if (!(nodo instanceof HTMLElement) || typeof nodo.animate !== 'function') return;

    /* Una sola lectura de layout. Es barata porque la pantalla tiene
       `contain: size layout`: medir recalcula el teléfono, no la portada. */
    const alto = nodo.offsetHeight;
    const hueco = nacioGrupo ? -HUECO_ENTRE_DIAS : 0;
    nodo.style.overflow = 'hidden';

    const entrada = nodo.animate(
      [
        { height: '0px', marginBottom: `${hueco}px`, opacity: 0 },
        { height: `${alto}px`, marginBottom: '0px', opacity: 1 },
      ],
      { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    const soltar = () => {
      nodo.style.overflow = '';
    };
    entrada.onfinish = soltar;
    entrada.oncancel = soltar;

    return () => entrada.cancel();
  }, [aplicados, quieto]);

  const categoria = CATALOGO_BASE.de(pasoActual.category);
  const esIngreso = pasoActual.kind === 'ingreso';
  const colorMovimiento = esIngreso ? 'var(--fin-in)' : 'var(--fin-out)';
  const montoFirmado = `${esIngreso ? '+' : '−'}${formatCop(pasoActual.amountCop)}`;
  const reconociendo = !quieto && !completo && (fase === 'reconocido' || fase === 'aplicado');
  /* El micrófono «escucha» mientras se teclea la frase: en la app, tocarlo
     cambia el icono por el cuadrado de detener y lo hace latir. */
  const escuchando = corriendo && !completo && fase === 'tecleando' && !listo;
  /* La burbuja solo existe mientras hay algo dicho que contar. */
  const hayDictado =
    !quieto && !completo && fase !== 'reapareciendo' && (fase !== 'tecleando' || visible.length > 0);

  /* La frase se queda entera cuando deja de teclearse. `useTecleo` la vacía al
     apagarse —es lo suyo, sirve para escribir— pero leer de él fuera de su fase
     borraba la frase en el mismísimo instante en que aparecía su consecuencia.
     Se destruía la causa en el momento del efecto: el visitante nunca llegaba a
     ver juntas "mercado en el éxito 180 mil" y la fila "Mercado −$184.200", que
     es lo único que este mockup tiene que demostrar. */
  const textoBarra = fase === 'tecleando' ? visible : pasoActual.frase;

  return (
    <div className="telefono-envoltura" ref={ref} aria-hidden="true">
      <div className="telefono-marco">
        <span className="telefono-boton-accion" />
        <span className="telefono-boton-vol arriba" />
        <span className="telefono-boton-vol abajo" />
        <span className="telefono-boton-lateral" />

        <div className="telefono-pantalla">
          <span className="isla-dinamica" />
          <BarraEstado />

          <div className={`pantalla-app ${reiniciando ? 'reiniciando' : ''}`}>
            {/* La cabecera de Inicio. En la app sigue el ojo, la lupa y los
                ajustes, pero en un iPhone de 393px ya no caben al lado de la
                racha; aquí se queda lo que de verdad se alcanza a ver. */}
            <div className="flex items-center justify-between">
              <span className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--fin-soft)] px-4 py-2 text-[15px] font-semibold text-[var(--fin-ink)] shadow-xs">
                <IconoSimbolo valor="CalendarDays" className="h-4 w-4 text-[13px] opacity-80" />
                <span className="font-bold">{monthKeyLabel(MES_ACTUAL)}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--fin-ink-faint)]" strokeWidth={2.5} />
              </span>

              <span className="flex h-8.5 shrink-0 items-center gap-1.5 rounded-full border border-[var(--fin-warn)]/35 bg-[var(--fin-warn-bg)] px-2.5 text-[12px] font-bold text-[var(--fin-warn-ink)]">
                <IconoSimbolo valor="Flame" className="h-4 w-4" />
                <span className="tabular-nums">{RACHA_DEMO} días</span>
                <span>Activa</span>
              </span>
            </div>

            <div className="flex flex-col items-center justify-center pt-5 pb-2 text-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-[var(--fin-soft)]/75 px-3 py-1 text-[13px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">
                Dinero disponible
              </span>

              {/* El saldo, y pegada a él la cifra de lo que acaba de cambiar.
                  Esa pastilla es de la portada, no de la app: es la que hace
                  legible "la suma". Sin ella el número grande se mueve y el
                  visitante ve que cambió, pero no CUÁNTO. */}
              <div className="saldo-zona mt-2">
                <div
                  className="tabular-nums text-[var(--fin-ink)]"
                  style={{ font: 'var(--fin-t-cifra)', letterSpacing: 'var(--fin-track-cifra)' }}
                >
                  <CifraViva valor={saldo} formato={formatCop} animar={!cifrasQuietas} />
                </div>

                {fase === 'aplicado' && !completo && !quieto && (
                  <motion.span
                    key={paso}
                    className="saldo-delta"
                    style={{ color: colorMovimiento }}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: [0, 1, 1, 0], y: [6, -2, -6, -16] }}
                    transition={{ duration: 1.5, times: [0, 0.18, 0.62, 1], ease: 'easeOut' }}
                  >
                    {montoFirmado}
                  </motion.span>
                )}
              </div>

              <p className="mt-1 text-[13px] text-[var(--fin-ink-faint)]">
                Saldo total menos ahorros reservados y obligaciones.
              </p>

              <div className="mt-3.5 flex justify-center">
                <span className="flex items-center gap-2.5 rounded-full bg-[var(--fin-soft)] px-4 py-2 text-[13.5px] font-bold tabular-nums shadow-xs">
                  <span style={{ color: 'var(--fin-out)' }}>
                    ↓ <CifraViva valor={gastos} formato={formatMontoCompacto} animar={!cifrasQuietas} retraso={180} />
                  </span>
                  <span className="text-[var(--fin-line)]">|</span>
                  <span style={{ color: 'var(--fin-in)' }}>
                    ↑ <CifraViva valor={ingresos} formato={formatMontoCompacto} animar={!cifrasQuietas} retraso={180} />
                  </span>
                </span>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-semibold text-[var(--fin-ink)]">Movimientos</h2>
                <span className="px-2 py-2 text-[var(--fin-ink-soft)]">
                  <Search className="h-4 w-4" />
                </span>
              </div>
              <div ref={listaRef}>
                <TransactionList transactions={movimientos} />
              </div>
            </div>
          </div>

          {/* LO QUE SE DICTA
              Va donde la app pone sus avisos, justo encima de la barra de
              anotar. La frase se queda cuando ya se entendió y a su lado nace la
              categoría: así el visitante ve juntas la causa —"gasté 45 mil en
              almuerzo"— y el efecto —Comida, −$45.000—, que es lo único que
              este teléfono tiene que demostrar. */}
          {hayDictado && (
            <div className={`tel-dictado ${reconociendo ? 'entendido' : ''}`}>
              {!reconociendo && <span className="tel-dictado-punto" />}
              <span className="tel-dictado-texto">
                {textoBarra}
                {escuchando && <span className="tel-dictado-cursor" />}
              </span>
              {reconociendo && (
                <motion.span
                  key={`chip-${paso}`}
                  className="tel-dictado-categoria"
                  style={{ background: `${categoria.color}1f`, color: categoria.color }}
                  initial={{ opacity: 0, scale: 0.8, x: 8 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  transition={{ duration: 0.32, ease: [0.34, 1.56, 0.64, 1] }}
                >
                  <span className="text-[13px]">{categoria.emoji}</span>
                  {categoria.nombre}
                </motion.span>
              )}
            </div>
          )}

          {/* La barra flotante de `BotonAnotar`: a mano, foto, buscar y el
              micrófono rosado. */}
          <div className="tel-anotar">
            <div className="tel-anotar-controles">
              <span><Keyboard className="h-5 w-5" strokeWidth={2.5} /></span>
              <span><Camera className="h-5 w-5" strokeWidth={2.5} /></span>
              <span><Search className="h-5 w-5" strokeWidth={2.5} /></span>
            </div>
            <span className={`tel-anotar-mic ${escuchando ? 'escuchando' : ''}`}>
              {escuchando ? (
                <Square className="h-6 w-6" strokeWidth={3} />
              ) : (
                <Mic className="h-7 w-7" strokeWidth={2.5} />
              )}
            </span>
          </div>

          {/* La barra de pestañas de `LukAppShell`, con las mismas secciones. */}
          <div className="tel-pestanas">
            {SECTIONS.map((item) => {
              const activa = item.id === 'inicio';
              return (
                <span key={item.id} className={`tel-pestana ${activa ? 'activa' : ''}`}>
                  <span className="flex h-7 w-12 items-center justify-center">
                    <item.icon className="h-[22px] w-[22px] shrink-0" strokeWidth={activa ? 2.4 : 1.9} />
                  </span>
                  <span className="tel-pestana-nombre">{item.label}</span>
                </span>
              );
            })}
          </div>

          <span className="indicador-inicio" />
        </div>
      </div>
    </div>
  );
};
