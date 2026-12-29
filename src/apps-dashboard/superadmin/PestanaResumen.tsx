import React, { useMemo } from 'react';
import { ChevronRight, Loader2, RefreshCw, UserPlus } from 'lucide-react';
import { GraficaBarrasUnificada } from './GraficaBarrasUnificada';
import { formatearFechaCorta, safeNum, safeNumDesconocido } from './formato';
import { resumirUsuarios, type ResumenAdmin } from './resumen';
import type { TabSuperadmin } from './tipos';
import type { UsuariosAdmin } from './usuarios';

/** Una cifra que lleva a la pestaña donde está el detalle. */
const Tarjeta: React.FC<{ titulo: string; valor: number | null | undefined; nota: string; alTocar: () => void }> = ({ titulo, valor, nota, alTocar }) => (
  <button
    type="button"
    onClick={alTocar}
    className="group flex flex-col rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 text-left shadow-sm transition-colors hover:border-purple-500/50"
  >
    <span className="flex items-start justify-between gap-1 text-xs font-bold text-[var(--fin-ink-soft)]">
      {titulo}
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--fin-ink-faint)] transition-transform group-hover:translate-x-0.5" />
    </span>
    <span className="mt-2 block text-3xl font-extrabold tabular-nums tracking-tight sm:text-4xl">{safeNumDesconocido(valor)}</span>
    <span className="mt-1.5 block text-[11px] leading-relaxed text-[var(--fin-ink-soft)]">{nota}</span>
  </button>
);

export const PestanaResumen: React.FC<{
  r: ResumenAdmin;
  u: UsuariosAdmin;
  irA: (tab: TabSuperadmin) => void;
}> = ({ r, u, irA }) => {
  const { cifras, cargandoResumen, errorResumen, fetchResumen } = r;
  const { usuarios, loadingUsuarios, errorUsuarios, fetchUsuarios } = u;
  const personas = useMemo(() => resumirUsuarios(usuarios, new Date()), [usuarios]);
  const cargando = cargandoResumen || loadingUsuarios;
  // Si la lista falló, sus cifras se muestran como desconocidas, no en cero.
  const siHay = (n: number) => (errorUsuarios ? null : n);
  const porcentaje = (n: number) => (personas.total ? Math.round((n / personas.total) * 100) : 0);
  const error = errorUsuarios ?? errorResumen;

  const grupos = [
    { texto: 'Entraron hoy', n: personas.grupos.hoy, activo: true },
    { texto: 'En los últimos 7 días', n: personas.grupos.semana, activo: true },
    { texto: 'Hace entre 7 y 30 días', n: personas.grupos.mes, activo: true },
    { texto: 'Hace más de 30 días', n: personas.grupos.dormidos, activo: false },
    { texto: 'Nunca han entrado', n: personas.grupos.nunca, activo: false },
  ];

  if (cargando && !cifras && usuarios.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center" role="status" aria-label="Cargando el resumen">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--fin-ink-faint)]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Resumen</h2>
          <p className="mt-1 text-xs text-[var(--fin-ink-soft)]">Cómo va LukApp. Toca una cifra para ver el detalle.</p>
        </div>
        <button
          type="button"
          onClick={() => { void fetchUsuarios(); void fetchResumen(); }}
          disabled={cargando}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-2 text-xs font-bold text-[var(--fin-ink-soft)] transition-colors hover:text-[var(--fin-ink)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <Tarjeta
          titulo="Usuarios totales"
          valor={siHay(personas.total)}
          nota="Todas las cuentas creadas"
          alTocar={() => irA('usuarios')}
        />
        <Tarjeta
          titulo="Usuarios activos"
          valor={siHay(personas.activos30)}
          nota={errorUsuarios ? 'Últimos 30 días' : `Últimos 30 días · ${porcentaje(personas.activos30)} % del total`}
          alTocar={() => irA('usuarios')}
        />
        <Tarjeta
          titulo="Usuarios nuevos"
          valor={siHay(personas.nuevos30)}
          nota={errorUsuarios ? 'Últimos 30 días' : `Últimos 30 días · ${safeNum(personas.nuevosAntes)} en los 30 anteriores`}
          alTocar={() => irA('usuarios')}
        />
        <Tarjeta
          titulo="Con Premium"
          valor={cifras?.premium}
          nota={cifras?.premiumCortesia == null ? 'Suscripciones vigentes' : `Vigentes · ${safeNum(cifras.premiumCortesia)} de cortesía`}
          alTocar={() => irA('facturacion')}
        />
      </div>

      {!errorUsuarios && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 shadow-sm sm:p-6">
            <h3 className="text-sm font-bold">Última vez que abrieron LukApp</h3>
            <ul className="mt-4 space-y-3.5">
              {grupos.map((g) => (
                <li key={g.texto}>
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="text-[var(--fin-ink-soft)]">{g.texto}</span>
                    <span className="font-bold tabular-nums">
                      {safeNum(g.n)} <span className="font-medium text-[var(--fin-ink-soft)]">· {porcentaje(g.n)} %</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--fin-soft)]" aria-hidden="true">
                    <div
                      className={`h-full rounded-full ${g.activo ? 'bg-purple-600' : 'bg-[var(--fin-ink-faint)]'}`}
                      style={{ width: `${personas.total ? (g.n / personas.total) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <GraficaBarrasUnificada
            titulo="Usuarios nuevos por día"
            subtitulo="Últimos 30 días"
            icono={<UserPlus className="h-4 w-4 text-sky-500" />}
            items={personas.nuevosPorDia.map((d) => ({ id: d.fecha, etiqueta: formatearFechaCorta(d.fecha), valor: d.nuevos }))}
            vacio="Nadie se ha registrado en los últimos 30 días."
            unidad={['usuario', 'usuarios']}
            pieDeGrafica={(
              <div className="mt-2 flex justify-between text-[10px] text-[var(--fin-ink-soft)]">
                <span>{formatearFechaCorta(personas.nuevosPorDia[0]!.fecha)}</span>
                <span>Hoy</span>
              </div>
            )}
          />
        </div>
      )}

      <section>
        <h3 className="mb-3 text-sm font-bold">Qué está pasando en la app</h3>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          <Tarjeta
            titulo="Movimientos anotados"
            valor={cifras?.movimientos30}
            nota={[
              'Últimos 30 días',
              cifras?.movimientosAntes == null ? null : `${safeNum(cifras.movimientosAntes)} en los 30 anteriores`,
              cifras?.movimientosTotal == null ? null : `${safeNum(cifras.movimientosTotal)} en total`,
            ].filter(Boolean).join(' · ')}
            alTocar={() => irA('auditoria')}
          />
          <Tarjeta titulo="Preguntas a Luki" valor={cifras?.consultasIA30} nota="Últimos 30 días" alTocar={() => irA('ia-tokens')} />
          <Tarjeta titulo="Páginas vistas" valor={cifras?.visitas30} nota="Últimos 30 días" alTocar={() => irA('visitantes')} />
          <Tarjeta titulo="Fallos registrados" valor={cifras?.fallos24h} nota="Últimas 24 horas" alTocar={() => irA('auditoria')} />
        </div>
      </section>
    </div>
  );
};
