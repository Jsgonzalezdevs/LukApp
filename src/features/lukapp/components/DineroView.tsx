import { nombreVisibleCuenta } from '../lib/entidadesFinancieras';
import { entidadDeCuenta, estiloEntidad } from '../lib/entidadesFinancieras';
import type { PanelAjustes } from '../sections';
import { AccesosFunciones } from './AccesosFunciones';
import React from 'react';
import { Star } from 'lucide-react';
import type { Transaction } from '../types';
import type { Cajita, CajitaMovimiento, CajitaTipo } from '../data/modelos';
import { ES_PASIVO, etiquetaTipoCajita } from '../data/modelos';
import { idsPasivos, patrimonio, saldosPorCajita, totalPorTipo } from '../lib/cajitas';
import { formatCop } from '../lib/formatCop';
import { AnimatedNumber } from './AnimatedNumber';
import { resumenTarjeta } from '../lib/tarjetas';
import { monthKey, bogotaDate } from '../lib/localDate';
import { FilaCuenta } from './FilaCuenta';
import { IconoCuenta } from './IconoCuenta';
import { componerCuentas } from '../lib/composicionCuentas';

interface DineroViewProps {
  cabecera?: React.ReactNode;
  onAbrirHerramienta?: (panel: PanelAjustes) => void;
  transacciones: readonly Transaction[];
  cajitas: readonly Cajita[];
  movimientos: readonly CajitaMovimiento[];
  mostrarAhorro: boolean;
  /** Abre el detalle de una cuenta: historial, saldo, editar. */
  onAbrir: (cajita: Cajita) => void;
  /** Abre el espacio dedicado a tarjetas, incluso si aún no hay ninguna. */
  onAbrirTarjetas: () => void;
  onCrear: () => void;
  onCrearAhorro?: () => void;
  modoPrivacidad?: boolean;
  cuentaFavoritaId?: string | null;
}

/** Los tres grupos en que se parte la lista. */
const GRUPOS: ReadonlyArray<{ tipos: CajitaTipo[]; titulo: string; inversion?: boolean }> = [
  { tipos: ['cuenta'], titulo: 'Cuentas' },
  { tipos: ['cajita'], titulo: '🐷 Ahorro disponible', inversion: false },
  { tipos: ['cajita'], titulo: '📈 Inversiones', inversion: true },
  { tipos: ['tarjeta'], titulo: 'Tarjetas de crédito' },
  { tipos: ['deuda'], titulo: 'Deudas' },
];

/** Cuentas, ahorros y pasivos, con accesos a metas, importación y herramientas compartidas. */
export const DineroView: React.FC<DineroViewProps> = ({
  cabecera,
  transacciones,
  cajitas,
  movimientos,
  mostrarAhorro,
  onAbrir,
  onAbrirHerramienta,
  onAbrirTarjetas,
  onCrear,
  onCrearAhorro,
  modoPrivacidad = false,
  cuentaFavoritaId = null,
}) => {
  const saldos = saldosPorCajita(movimientos, transacciones, idsPasivos(cajitas));
  const vivas = cajitas.filter((c) => c.archivedAt === null);
  const soloEfectivo = vivas.length > 0 && vivas.every((c) => c.tipo === 'cuenta' && c.claseCuenta === 'efectivo');
  const resumen = patrimonio(cajitas, movimientos, transacciones);
  const inversionesCop = vivas.filter((c) => c.tipo === 'cajita' && c.esInversion).reduce((s, c) => s + (saldos.get(c.id) ?? 0), 0);
  const ahorrosDisponiblesCop = vivas.filter((c) => c.tipo === 'cajita' && !c.esInversion).reduce((s, c) => s + (saldos.get(c.id) ?? 0), 0);
  const reservadoCop = mostrarAhorro ? 0 : ahorrosDisponiblesCop;
  const deudaTarjetasCop = Math.abs(totalPorTipo(cajitas, movimientos, 'tarjeta', transacciones));
  const disponibleCop = resumen.totalCop - inversionesCop - reservadoCop - (resumen.deudasCop - deudaTarjetasCop);

  return (
    <div className="flex flex-col gap-8">
      {cabecera}
      {/* La misma cifra que en Inicio, en el mismo sitio de la pantalla. Es a
 propósito: tocaste un número y sigues viendo ese número, así que se
 entiende que entraste a su detalle y no a otra parte. */}
      <div>
        <p className="text-center text-[13px] text-[var(--fin-ink-faint)]">
          {modoPrivacidad ? 'Disponible (cifras ocultas)' : 'Disponible'}
        </p>
        <p
          className="mt-1 text-center tabular-nums text-[var(--fin-ink)]"
          style={{ font: 'var(--fin-t-cifra)', letterSpacing: 'var(--fin-track-cifra)' }}
        >
          <AnimatedNumber
            value={disponibleCop}
            format={(val) => (modoPrivacidad ? '$ ••••••' : formatCop(val))}
          />
        </p>
      </div>
      <p className="-mt-6 text-center text-[13px] text-[var(--fin-ink-faint)]">
        Saldo total menos ahorros reservados y obligaciones. Toca una cuenta para actualizar su saldo.
      </p>

      {vivas.length === 0 ? (
        <div className="rounded-[var(--fin-r-card)] border border-dashed border-[var(--fin-line)] px-5 py-8 text-center">
          <p className="text-[17px] font-semibold text-[var(--fin-ink)]">Crea tu primera cuenta</p>
          <p className="mx-auto mt-2 max-w-xs text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
            Puede ser tu billetera, un banco o una alcancía. Es solo un nombre: nunca pedimos claves.
          </p>
          <button
            type="button"
            onClick={onCrear}
            className="mt-5 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-5 py-3 text-[15px] font-semibold text-[var(--fin-on-accent)]"
          >
            Agregar una cuenta
          </button>
        </div>
      ) : null}

      {GRUPOS.map((grupo) => {
        const porSaldo = vivas
          .filter((c) => grupo.tipos.includes(c.tipo) && (grupo.inversion === undefined || Boolean(c.esInversion) === grupo.inversion))
          .sort((a, b) => {
            const saldoA = saldos.get(a.id) ?? 0;
            const saldoB = saldos.get(b.id) ?? 0;
            return saldoB - saldoA;
          });
        const delGrupo = grupo.tipos[0] === 'cuenta' ? componerCuentas(porSaldo, cuentaFavoritaId) : porSaldo;
        if (delGrupo.length === 0) return null;

        return (
          <section key={grupo.titulo}>
            <div className="flex items-center justify-between px-1 pb-2">
              <h2 className="text-[13px] text-[var(--fin-ink-faint)]">{grupo.titulo}</h2>
              {grupo.tipos[0] === 'cuenta' && delGrupo.length > 2 ? <span className="text-[13px] text-[var(--fin-ink-faint)]">Por color</span> : null}
              {grupo.tipos.length === 1 && grupo.tipos[0] === 'tarjeta' ? (
                <button
                  type="button"
                  onClick={onAbrirTarjetas}
                  className="text-[13px] font-semibold text-[var(--fin-ink-soft)] underline underline-offset-4"
                >
                  Ver todas
                </button>
              ) : null}
            </div>

            <ul className={grupo.tipos[0] === 'cuenta' ? 'cuentas-lista' : 'overflow-hidden rounded-[var(--fin-r-card)] bg-[var(--fin-card)]'}>
              {delGrupo.map((cajita, i) => {
                if (cajita.tipo === 'cuenta') {
                  return <li key={cajita.id} data-guia={i === 0 ? 'dinero-cuenta' : undefined}><FilaCuenta cuenta={cajita} saldo={saldos.get(cajita.id) ?? 0} privacidad={modoPrivacidad} principal={cajita.id === cuentaFavoritaId} onAbrir={onAbrir} /></li>;
                }
                const entidad = entidadDeCuenta(cajita);
                const saldo = saldos.get(cajita.id) ?? 0;
                const pasivo = ES_PASIVO[cajita.tipo];
                const meta = cajita.metaCop;
                const pct = meta && meta > 0 ? Math.min(100, (saldo / meta) * 100) : null;
                const pagoMensualCop = cajita.tipo === 'tarjeta'
                  ? resumenTarjeta(cajita, Math.abs(saldo), transacciones, movimientos, monthKey(bogotaDate()), bogotaDate()).pagoSiguienteCop
                  : 0;

                return (
                  <li key={cajita.id}>
                    <button
                      type="button"
                      onClick={() => onAbrir(cajita)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--fin-soft)] focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-current"
                      style={{
                        ...(entidad ? estiloEntidad(entidad) : {}),
                        // La línea empieza donde empieza el texto, no en el
                        // borde: así se lee como una lista y no como filas
                        // sueltas. Es el patrón de Ajustes de iOS.
                        boxShadow:
                          i < delGrupo.length - 1 ? 'inset 0 -1px 0 0 var(--fin-line)' : undefined,
                      }}
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)]"
                        aria-hidden="true"
                      >
                        <IconoCuenta cuenta={cajita} tamano={22} className="text-[var(--fin-ink-soft)]" trazo={2} />
                      </span>

                      <span className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[17px] font-semibold text-[var(--fin-ink)]">
                            {nombreVisibleCuenta(cajita)}
                          </span>
                          {cajita.id === cuentaFavoritaId && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fin-warn-bg)] px-2 py-1 text-[13px] font-bold text-[var(--fin-warn-ink)] text-[var(--fin-warn-ink)]">
                              <Star className="h-3 w-3 fill-amber-500 text-[var(--fin-warn-ink)]" /> Principal
                            </span>
                          )}
                        </div>
                        <span className="mt-1 block text-[13px] text-[var(--fin-ink-faint)]">
                          {cajita.tipo === 'tarjeta' && pagoMensualCop > 0
                            ? `Pago mensual estimado: ${formatCop(pagoMensualCop)}`
                            : etiquetaTipoCajita(cajita)}
                        </span>
                        {pct !== null ? (
                          <>
                            <span className="mt-2 block h-1 overflow-hidden rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)]">
                              <span
                                className="block h-full rounded-[var(--fin-r-pill)] bg-[var(--fin-accent)]"
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                            <span className="mt-1 block text-[13px] text-[var(--fin-ink-faint)]">
                              {Math.round(pct)}% de {formatCop(meta ?? 0)}
                            </span>
                          </>
                        ) : null}
                      </span>

                      <span
                        className="shrink-0 text-[17px] font-semibold tabular-nums"
                        style={{ color: entidad ? entidad.texto : pasivo ? 'var(--fin-out)' : 'var(--fin-ink)' }}
                      >
                        {modoPrivacidad ? '$ ••••••' : formatCop(saldo)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {onCrearAhorro ? (
        <button
          type="button"
          onClick={onCrearAhorro}
          className="min-h-12 rounded-[var(--fin-r-pill)] bg-[var(--fin-accent)] px-5 py-3 text-[15px] font-semibold text-[var(--fin-on-accent)] transition-transform active:scale-[0.98] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fin-accent)]"
        >
          🐷 Crear ahorro
        </button>
      ) : null}

      {soloEfectivo ? (
        <div className="rounded-[var(--fin-r-card)] border border-dashed border-[var(--fin-line)] px-5 py-5">
          <p className="text-[17px] font-semibold text-[var(--fin-ink)]">👛 ¿Qué es una cuenta?</p>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
            Es cada lugar donde guardas plata: tu billetera, un banco, una alcancía. Toca «Agregar cuenta» y ponle el
            nombre que quieras; el saldo lo escribes solo si te sirve.
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--fin-ink-faint)]">
            🔒 LukApp no se conecta a tu banco ni te pide claves o números de cuenta.
          </p>
        </div>
      ) : null}

      {vivas.length > 0 ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCrear}
            data-guia="dinero-agregar"
            className="rounded-[var(--fin-r-card)] bg-[var(--fin-card)] px-4 py-4 text-[15px] font-semibold text-[var(--fin-ink-soft)] transition-colors hover:text-[var(--fin-ink)]"
          >
            Agregar cuenta
          </button>
          <button
            type="button"
            onClick={onAbrirTarjetas}
            className="rounded-[var(--fin-r-card)] bg-[var(--fin-soft)] px-4 py-4 text-[15px] font-semibold text-[var(--fin-ink)] transition-colors hover:bg-[var(--fin-line)]"
          >
            Tarjetas de crédito
          </button>
        </div>
      ) : null}
      {onAbrirHerramienta ? <details className="rounded-[var(--fin-r-card)] border border-[var(--fin-line)] p-4"><summary className="cursor-pointer font-semibold text-[var(--fin-ink)]">Más herramientas</summary><div className="mt-3"><AccesosFunciones paneles={['metas', 'extractos', 'compartido', 'vaquitas', 'dividir-cuenta', 'gmf']} onAbrir={onAbrirHerramienta} /></div></details> : null}
    </div>
  );
};
