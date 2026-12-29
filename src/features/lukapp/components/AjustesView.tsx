import { IconoSimbolo } from './IconoSimbolo';
import React, { useState } from 'react';
import { ChevronRight, Clock } from 'lucide-react';
import { panelesVisibles } from '../lib/botWhatsapp';
import type { PanelAjustes } from '../sections';
import { useRecordatorioRacha } from '../data/usePreferencias';
import { TarjetaPremium } from './TarjetaPremium';
import { VERSION_ETIQUETA } from '../../../version';

interface AjustesViewProps {
  onBuscarFunciones?: () => void;
  onAbrir: (panel: PanelAjustes) => void;
  temaToggle?: React.ReactNode;
  cuenta?: { email: string; onSalir: () => void };
  mostrarAhorro: boolean;
  onMostrarAhorro: (valor: boolean) => void;
  mostrarEfectivoSeparado: boolean;
  onMostrarEfectivoSeparado: (valor: boolean) => void;
  mostrarDecisiones: boolean;
  onMostrarDecisiones: (valor: boolean) => void;
  mostrarProximosPagos: boolean;
  onMostrarProximosPagos: (valor: boolean) => void;
  /** Lleva a Inicio y empieza el recorrido desde el primer paso. */
  onVolverAVerGuia?: () => void;
  esAdmin?: boolean;
  /** Falso mientras el plan carga: la tarjeta ofrece Premium hasta saber que ya lo tienes. */
  esPremium?: boolean;
  /** Abre la página de beneficios de Premium, que lleva a los planes y precios. */
  onVerPremium?: () => void;
}

const ICONOS: Record<PanelAjustes, string> = {
  forecast: '📈',
  categorias: '🏷️',
  topes: '🎯',
  periodo: '🗓️',
  metas: '🚩',
  recurrentes: '🔁',
  compartido: '👫',
  'dividir-cuenta': '🍽️',
  vaquitas: '🐮',
  extractos: '📥',
  revisiones: '🧭',
  atajos: '💳',
  whatsapp: '💬',
  gmf: '🏛️',
  nombres: '👥',
  contraseña: '🔑',
  respaldo: '💾',
  'funciones-solicitadas': '🔧',
  cuenta: '☁️',
};

/** Los bloques en que se parte la lista. Agrupar por tema hace que no haya
 * que leer las filas para encontrar una. */
const BLOQUES: ReadonlyArray<{ titulo: string; paneles: readonly PanelAjustes[] }> = [
  { titulo: 'Preferencias', paneles: ['categorias', 'periodo', 'whatsapp', 'atajos'] },
  { titulo: 'Tus datos', paneles: ['revisiones', 'nombres', 'respaldo'] },
  { titulo: 'Comunidad', paneles: ['funciones-solicitadas'] },
];

/** Una fila de la lista: icono, nombre, explicación debajo, y flecha. */
const Fila: React.FC<{
  icono: string;
  titulo: string;
  ayuda?: string;
  ultima: boolean;
  onClick: () => void;
}> = ({ icono, titulo, ayuda, ultima, onClick }) => (
  <li>
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-[var(--fin-soft)]"
      style={{ boxShadow: ultima ? undefined : 'inset 0 -1px 0 0 var(--fin-line)' }}
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
        aria-hidden="true"
      >
        <IconoSimbolo valor={icono} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">{titulo}</span>
        {ayuda ? (
          <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">
            {ayuda}
          </span>
        ) : null}
      </span>
      <ChevronRight
        className="h-4 w-4 shrink-0 text-[var(--fin-ink-ghost)]"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    </button>
  </li>
);

/**
 * Ajustes: todo lo que se configura una vez y no se vuelve a tocar.
 *
 * Antes esto eran 6 pestañas en una barra marcada `hidden lg:grid`, y ese
 * detalle escondía un bug de verdad: en el celular la barra nunca se pintaba,
 * así que el estado se quedaba siempre en 'ajustes' y Categorías, el 4x1000, el
 * Respaldo y el Informe eran imposibles de abrir desde un teléfono. 830 líneas
 * de código que no se podían alcanzar.
 *
 * Como lista de filas, existen en todas partes. Y encima caben las cosas que
 * antes ocupaban un puesto de navegación permanente sin merecerlo: importar
 * extractos del banco se usa 0 o 2 veces al año y era la vista más grande de
 * toda la app.
 */
export const AjustesView: React.FC<AjustesViewProps> = ({
  onAbrir,
  onBuscarFunciones,
  temaToggle,
  cuenta,
  mostrarAhorro,
  onMostrarAhorro,
  mostrarEfectivoSeparado,
  onMostrarEfectivoSeparado,
  mostrarDecisiones,
  onMostrarDecisiones,
  mostrarProximosPagos,
  onMostrarProximosPagos,
  onVolverAVerGuia,
  esAdmin,
  esPremium = false,
  onVerPremium,
}) => {
  const recordatorio = useRecordatorioRacha();
  const [sinPermiso, setSinPermiso] = useState(false);

  return (
    <div className="flex flex-col gap-7">
      <h1
        className="px-1 text-[var(--fin-ink)]"
        style={{ font: 'var(--fin-t-titulo-xl)', letterSpacing: 'var(--fin-track-titulo-xl)' }}
      >
        Ajustes
      </h1>

    {cuenta && onVerPremium ? <TarjetaPremium esPremium={esPremium} onAbrir={onVerPremium} /> : null}

    {onBuscarFunciones ? <button type="button" data-guia="mas-buscar" onClick={onBuscarFunciones} className="rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-4 py-3 text-left text-[var(--fin-ink)]">Buscar una función de LukApp</button> : null}
    {BLOQUES.map((bloque) => (
      <section key={bloque.titulo}>
        <h2 className="px-1 pb-2 text-[13px] text-[var(--fin-ink-faint)]">{bloque.titulo}</h2>
        <ul className="overflow-hidden rounded-[var(--fin-r-card)] bg-[var(--fin-card)]">
          {bloque.paneles.map((id, i) => {
            const def = panelesVisibles().find((p) => p.id === id);
            if (!def) return null;
            return (
              <Fila
                key={id}
                icono={ICONOS[id]}
                titulo={def.label}
                ayuda={def.ayuda}
                ultima={i === bloque.paneles.length - 1}
                onClick={() => onAbrir(id)}
              />
            );
          })}
        </ul>
      </section>
    ))}

    <section>
      <h2 className="px-1 pb-2 text-[13px] text-[var(--fin-ink-faint)]">La app</h2>
      <div className="overflow-hidden rounded-[var(--fin-r-card)] bg-[var(--fin-card)]">
        <label className="flex cursor-pointer items-center gap-3 px-4 py-4" style={{ boxShadow: 'inset 0 -1px 0 0 var(--fin-line)' }}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none" aria-hidden="true"><IconoSimbolo valor="CalendarDays" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">Próximos pagos en Inicio</span>
            <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">Mostrar u ocultar esta sección</span>
          </span>
          <input type="checkbox" checked={mostrarProximosPagos} onChange={(e) => onMostrarProximosPagos(e.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--fin-in)]" />
        </label>
        {/* Este interruptor vivía escondido dentro de una vista de contenido, que
 es el sitio donde nadie va a buscar un ajuste. */}
        <label
          className="flex cursor-pointer items-center gap-3 px-4 py-4"
          style={{ boxShadow: 'inset 0 -1px 0 0 var(--fin-line)' }}
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
            aria-hidden="true"
          >
            <IconoSimbolo valor="PiggyBank" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">
              Contar los ahorros
            </span>
            <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">
              Suma lo que tienes guardado al total de arriba
            </span>
          </span>
          <input
            type="checkbox"
            checked={mostrarAhorro}
            onChange={(e) => onMostrarAhorro(e.target.checked)}
            className="h-6 w-6 shrink-0 accent-[var(--fin-in)]"
          />
        </label>

        <label className="flex cursor-pointer items-center gap-3 px-4 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none" aria-hidden="true"><IconoSimbolo valor="TrendingUp" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">Mostrar decisiones financieras</span>
            <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">Ver cuánto puedes gastar y simular compras</span>
          </span>
          <input type="checkbox" checked={mostrarDecisiones} onChange={(e) => onMostrarDecisiones(e.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--fin-in)]" />
        </label>

        <label
          className="flex cursor-pointer items-center gap-3 px-4 py-4"
          style={{
            boxShadow:
              onVolverAVerGuia || temaToggle || cuenta
                ? 'inset 0 -1px 0 0 var(--fin-line)'
                : undefined,
          }}
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
            aria-hidden="true"
          >
            <IconoSimbolo valor="Wallet" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">
              Mostrar efectivo por separado
            </span>
            <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">
              Desglosar el dinero en efectivo del total
            </span>
          </span>
          <input
            type="checkbox"
            checked={mostrarEfectivoSeparado}
            onChange={(e) => onMostrarEfectivoSeparado(e.target.checked)}
            className="h-6 w-6 shrink-0 accent-[var(--fin-in)]"
          />
        </label>

        {/* Recordatorio de Racha */}
        <div
          className="flex flex-col px-4 py-4"
          style={{
            boxShadow:
              onVolverAVerGuia || temaToggle || cuenta
                ? 'inset 0 -1px 0 0 var(--fin-line)'
                : undefined,
          }}
        >
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
                aria-hidden="true"
              >
                <IconoSimbolo valor="Bell" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">
                  Recordatorio diario de racha
                </span>
                <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">
                  Notificación si aún no has anotado gastos hoy
                </span>
              </span>
            </span>

            <input
              type="checkbox"
              checked={recordatorio.activo}
              onChange={async (e) => {
                if (e.target.checked) {
                  setSinPermiso(!(await recordatorio.activarRecordatorio()));
                } else {
                  setSinPermiso(false);
                  recordatorio.desactivarRecordatorio();
                }
              }}
              className="h-6 w-6 shrink-0 accent-amber-500"
            />
          </label>

          {sinPermiso ? (
            <p role="alert" className="ml-[52px] mt-2 text-[13px] leading-snug text-[var(--fin-warn-ink)]">
              No pudimos activar los avisos. Permite las notificaciones de LukApp en tu celular; en iPhone, primero agrégala a la pantalla de inicio.
            </p>
          ) : null}

          {recordatorio.activo && (
            <div className="mt-3 ml-12 flex items-center justify-between border-t border-[var(--fin-line)]/50 pt-2.5">
              <span className="text-[13px] font-medium text-[var(--fin-ink-soft)] flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-[var(--fin-warn-ink)]" />
                Hora de aviso:
              </span>
              <input
                type="time"
                aria-label="Hora del recordatorio"
                value={recordatorio.hora}
                onChange={(e) => recordatorio.cambiarHora(e.target.value)}
                className="rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-bg)] px-3 py-1 text-[17px] font-bold tabular-nums text-[var(--fin-ink)] focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}
        </div>

        {onVolverAVerGuia ? (
          <button
            type="button"
            onClick={onVolverAVerGuia}
            className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-[var(--fin-soft)]"
            style={{ boxShadow: 'inset 0 -1px 0 0 var(--fin-line)' }}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
              aria-hidden="true"
            >
              <IconoSimbolo valor="Plane" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">
                Volver a ver la guía
              </span>
              <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">
                Te vuelve a señalar cómo funciona la app
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--fin-ink-ghost)]"
              strokeWidth={2.5}
              aria-hidden="true"
            />
          </button>
        ) : null}

        {esAdmin ? (
          <button
            type="button"
            onClick={() => {
              window.location.href = '/ecosistema';
            }}
            className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-[var(--fin-soft)]"
            style={{ boxShadow: temaToggle || cuenta ? 'inset 0 -1px 0 0 var(--fin-line)' : undefined }}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-purple-500/15 text-[20px] leading-none"
              aria-hidden="true"
            >
              <IconoSimbolo valor="Shield" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">
                Ecosistema / Superadmin
              </span>
              <span className="mt-1 block text-[15px] leading-snug text-[var(--fin-ink-soft)]">
                Lanzador de aplicaciones, administración y analítica
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--fin-ink-ghost)]"
              strokeWidth={2.5}
              aria-hidden="true"
            />
          </button>
        ) : null}

        {temaToggle ? (
          <div
            className="flex items-center justify-between gap-3 px-4 py-4"
            style={{ boxShadow: cuenta ? 'inset 0 -1px 0 0 var(--fin-line)' : undefined }}
          >
            <span className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
                aria-hidden="true"
              >
                <IconoSimbolo valor="Moon" />
              </span>
              <span className="text-[17px] font-semibold text-[var(--fin-ink)]">Apariencia</span>
            </span>
            {temaToggle}
          </div>
        ) : null}

        {cuenta ? (
          <button
            type="button"
            onClick={() => onAbrir('cuenta')}
            className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-[var(--fin-soft)]"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[20px] leading-none"
              aria-hidden="true"
            >
              <IconoSimbolo valor="Cloud" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">Cuenta y Premium</span>
              <span className="mt-1 block truncate text-[15px] text-[var(--fin-ink-soft)]">
                {cuenta.email}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--fin-ink-ghost)]"
              strokeWidth={2.5}
              aria-hidden="true"
            />
          </button>
        ) : null}
      </div>
    </section>

    {/* A mano sin entrar a Cuenta: es lo primero que se pregunta en un reporte. */}
    <p className="text-center text-[11px] tabular-nums text-[var(--fin-ink-faint)]">LukApp {VERSION_ETIQUETA}</p>
  </div>
  );
};
