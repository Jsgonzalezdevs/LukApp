import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { type AuditoriaAdmin } from './auditoria';
import {
  type EventoExacto,
  type EventoRegistro,
  type FalloFrecuente,
  type OrigenEvento,
  type ResumenRegistro,
  type TipoEvento,
  type UsoApp,
  useRegistroEventos,
  useResumenRegistro,
} from './registroEventos';
import {
  NOMBRE_GRUPO_APP,
  anotadoPor,
  duracionLegible,
  explicarEvento,
  type ExplicacionEvento,
  lugarCorto,
  lugarLargo,
  nombreEstado,
} from './explicarEvento';
import { GRUPOS_APP, type GrupoApp } from '../../lib/clienteApp';

type Seccion = 'seguridad' | 'actividad' | 'fallos';

const SECCIONES: { id: Seccion; etiqueta: string; icono: React.ElementType }[] = [
  { id: 'seguridad', etiqueta: 'Seguridad', icono: ShieldCheck },
  { id: 'actividad', etiqueta: 'Actividad de usuarios', icono: Activity },
  { id: 'fallos', etiqueta: 'Fallos', icono: AlertTriangle },
];

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CO');

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { dateStyle: 'full', timeStyle: 'medium' });

const formatoNumero = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('es-CO');

const plural = (n: number, uno: string, varios: string) => `${formatoNumero(n)} ${n === 1 ? uno : varios}`;

/** «hace 3 min», «hace 2 h»: en los fallos frecuentes importa qué tan reciente es. */
const hace = (iso: string) => {
  const minutos = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutos < 1) return 'hace un momento';
  if (minutos < 60) return `hace ${minutos} min`;
  return `hace ${Math.round(minutos / 60)} h`;
};

export const PestanaAuditoria: React.FC<{
  a: AuditoriaAdmin;
  /** Abre la actividad de esta persona (botón «Ver actividad» de Usuarios). */
  correo?: string | null;
  alQuitarCorreo?: () => void;
}> = ({ a, correo = null, alQuitarCorreo }) => {
  const [seccion, setSeccion] = useState<Seccion>(correo ? 'actividad' : 'seguridad');
  // Si llega otra persona desde Usuarios con la pestaña ya abierta, se va a su actividad.
  const [correoVisto, setCorreoVisto] = useState(correo);
  if (correo !== correoVisto) {
    setCorreoVisto(correo);
    if (correo && seccion === 'seguridad') setSeccion('actividad');
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Registro de Auditoría</h2>
        <p className="mt-1 text-xs text-[var(--fin-ink-soft)]">
          Seguridad de administradores, lo que hace la gente en la app y lo que falla.
        </p>
      </div>

      <div role="tablist" aria-label="Secciones del registro" className="flex flex-wrap gap-2">
        {SECCIONES.map(({ id, etiqueta, icono: Icono }) => (
          <button
            key={id}
            role="tab"
            aria-selected={seccion === id}
            onClick={() => setSeccion(id)}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
              seccion === id
                ? 'border-transparent bg-[var(--fin-ink)] text-[var(--fin-bg)]'
                : 'border-[var(--fin-line)] bg-[var(--fin-card)] text-[var(--fin-ink-soft)] hover:bg-[var(--fin-soft)]'
            }`}
          >
            <Icono className="h-3.5 w-3.5" />
            {etiqueta}
          </button>
        ))}
      </div>

      {seccion === 'seguridad' ? (
        <ListaSeguridad a={a} />
      ) : (
        <SeccionEventos tipo={seccion === 'fallos' ? 'error' : 'actividad'} correo={correo} alQuitarCorreo={alQuitarCorreo} />
      )}
    </div>
  );
};

const BotonActualizar: React.FC<{ cargando: boolean; onClick: () => void }> = ({ cargando, onClick }) => (
  <button
    onClick={onClick}
    className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] px-3.5 py-2 text-xs font-bold text-[var(--fin-ink)] shadow-sm hover:bg-[var(--fin-soft)] transition-colors"
  >
    <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
    Actualizar
  </button>
);
const ListaSeguridad: React.FC<{ a: AuditoriaAdmin }> = ({ a }) => {
  const { logsAuditoria, loadingAuditoria, fetchAuditoria } = a;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--fin-ink-soft)]">
          Historial permanente: contraseñas, usuarios, roles, términos, planes y asesorías.
        </p>
        <BotonActualizar cargando={loadingAuditoria} onClick={fetchAuditoria} />
      </div>

      <div className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-6 shadow-sm">
        {loadingAuditoria && logsAuditoria.length === 0 ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--fin-ink-faint)]" />
          </div>
        ) : logsAuditoria.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center text-center text-xs text-[var(--fin-ink-faint)]">
            <History className="h-8 w-8 mb-2 opacity-40" />
            <p>Todavía no hay eventos importantes para mostrar.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {logsAuditoria.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border border-[var(--fin-line)] bg-[var(--fin-bg-soft)] p-4 text-xs"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-purple-600 dark:text-purple-400 text-sm">
                    {log.action}
                  </span>
                  <span className="text-[10px] text-[var(--fin-ink-faint)] tabular-nums">
                    {fecha(log.timestamp)}
                  </span>
                </div>
                {log.targetUser && (
                  <p className="text-[var(--fin-ink)] font-medium">
                    Objetivo: <span className="font-bold">{log.targetUser}</span>
                  </p>
                )}
                {log.details && (
                  <p className="text-[var(--fin-ink-soft)] text-[11px] mt-0.5">{log.details}</p>
                )}
                <p className="text-[10px] text-[var(--fin-ink-faint)] mt-2">
                  Ejecutado por Admin: <span className="font-medium">{log.adminEmail}</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const ORIGENES: { valor: OrigenEvento | null; etiqueta: string }[] = [
  { valor: null, etiqueta: 'Todo' },
  { valor: 'app', etiqueta: 'App' },
  { valor: 'servidor', etiqueta: 'Servidor' },
];

const RANGOS_USO: { dias: number; etiqueta: string }[] = [
  { dias: 1, etiqueta: '24 h' },
  { dias: 7, etiqueta: '7 días' },
  { dias: 30, etiqueta: '30 días' },
];

/**
 * Actividad y Fallos comparten el resumen: se queda montado al cambiar entre
 * las dos para no pedirlo otra vez. Cada lista tiene sus propios filtros.
 */
const SeccionEventos: React.FC<{ tipo: TipoEvento; correo: string | null; alQuitarCorreo?: () => void }> = ({ tipo, correo, alQuitarCorreo }) => {
  const [dias, setDias] = useState(7);
  const resumen = useResumenRegistro(dias);
  return (
    <ListaEventos
      key={tipo}
      tipo={tipo}
      correo={correo}
      alQuitarCorreo={alQuitarCorreo}
      resumen={resumen.resumen}
      dias={dias}
      setDias={setDias}
      recargarResumen={() => void resumen.recargar()}
    />
  );
};

const ListaEventos: React.FC<{
  tipo: TipoEvento;
  correo: string | null;
  alQuitarCorreo?: () => void;
  resumen: ResumenRegistro | null;
  dias: number;
  setDias: (dias: number) => void;
  recargarResumen: () => void;
}> = ({ tipo, correo, alQuitarCorreo, resumen, dias, setDias, recargarResumen }) => {
  const [origen, setOrigen] = useState<OrigenEvento | null>(null);
  const [app, setApp] = useState<GrupoApp | null>(null);
  const [buscar, setBuscar] = useState('');
  const [exacto, setExacto] = useState<EventoExacto | null>(null);
  const r = useRegistroEventos(tipo, { origen, app, buscar, correo, exacto });
  const esFallo = tipo === 'error';

  const elegirFallo = (f: FalloFrecuente) => {
    setExacto({ accion: f.accion, ruta: f.ruta });
    setBuscar('');
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--fin-ink-soft)]">
          {esFallo
            ? 'Peticiones rechazadas, errores de JavaScript y pantallas caídas. Se guardan 90 días.'
            : 'Lo que guarda, edita o elimina cada persona, y cuándo entra o sale. Sin montos ni descripciones. Se guarda 30 días.'}
          {' '}Toca cualquiera para ver la explicación.
        </p>
        <BotonActualizar
          cargando={r.cargando}
          onClick={() => {
            void r.recargar();
            recargarResumen();
          }}
        />
      </div>

      {r.resumen && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Contador etiqueta="Fallos últimas 24 h" valor={r.resumen.errores24h} alerta={(r.resumen.errores24h ?? 0) > 0} />
          <Contador etiqueta="Acciones últimas 24 h" valor={r.resumen.actividad24h} />
        </div>
      )}

      {!esFallo && resumen && (
        <UsoPorApp uso={resumen.usoPorApp} dias={dias} setDias={setDias} app={app} setApp={setApp} parcial={resumen.parcial} />
      )}
      {esFallo && resumen && <FallosFrecuentes fallos={resumen.fallosFrecuentes} elegido={exacto} alElegir={elegirFallo} />}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fin-ink-faint)]" />
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar por correo, acción o mensaje (ej. movimientos, racha)..."
            className="w-full rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] py-2 pl-8 pr-3 text-base text-[var(--fin-ink)] outline-none sm:text-sm focus:border-[var(--fin-ink-faint)]"
          />
        </label>
        <select
          value={app ?? ''}
          onChange={(e) => setApp((e.target.value || null) as GrupoApp | null)}
          aria-label="Filtrar por app"
          className="rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] px-2.5 py-1.5 text-base font-bold text-[var(--fin-ink)] outline-none sm:py-2 sm:text-xs"
        >
          <option value="">Todas las apps</option>
          {GRUPOS_APP.map((g) => (
            <option key={g} value={g}>{NOMBRE_GRUPO_APP[g]}</option>
          ))}
        </select>
        <div className="flex rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-0.5">
          {ORIGENES.map(({ valor, etiqueta }) => (
            <button
              key={etiqueta}
              onClick={() => setOrigen(valor)}
              aria-pressed={origen === valor}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
                origen === valor ? 'bg-[var(--fin-soft)] text-[var(--fin-ink)]' : 'text-[var(--fin-ink-faint)]'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      </div>

      {(correo || exacto || app) && (
        <div className="flex flex-wrap items-center gap-2">
          {correo && (
            <Filtro etiqueta={`${esFallo ? 'Fallos' : 'Actividad'} de ${correo}`} alQuitar={alQuitarCorreo} />
          )}
          {app && <Filtro etiqueta={`Solo ${NOMBRE_GRUPO_APP[app]}`} alQuitar={() => setApp(null)} />}
          {exacto && (
            <Filtro
              etiqueta={`Solo «${explicarEvento({ tipo, origen: 'servidor', accion: exacto.accion, ruta: exacto.ruta, estado: null }).titulo}»`}
              alQuitar={() => setExacto(null)}
            />
          )}
        </div>
      )}

      <div className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-3 shadow-sm sm:p-4">
        {r.faltaMigracion ? (
          <Vacio>
            Falta crear la tabla <code>registro_eventos</code> en Supabase: corre la migración{' '}
            <code>20261209120000_registro_eventos.sql</code> en el SQL Editor.
          </Vacio>
        ) : r.error ? (
          <Vacio>{r.error}</Vacio>
        ) : r.cargando && r.eventos.length === 0 ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--fin-ink-faint)]" />
          </div>
        ) : r.eventos.length === 0 ? (
          <Vacio>
            {correo || exacto || app || buscar || origen
              ? 'Nada con estos filtros.'
              : esFallo ? 'Sin fallos registrados.' : 'Todavía no hay actividad registrada.'}
          </Vacio>
        ) : (
          <ul className="divide-y divide-[var(--fin-line)]">
            {r.eventos.map((e) => <FilaEvento key={e.id} e={e} />)}
          </ul>
        )}

        {r.hayMas && !r.faltaMigracion && (
          <button
            onClick={r.cargarMas}
            disabled={r.cargando}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--fin-line)] py-2 text-xs font-bold text-[var(--fin-ink-soft)] hover:bg-[var(--fin-soft)] disabled:opacity-60"
          >
            {r.cargando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Cargar más
          </button>
        )}
      </div>
    </div>
  );
};

const Filtro: React.FC<{ etiqueta: string; alQuitar?: () => void }> = ({ etiqueta, alQuitar }) => (
  <span className="flex max-w-full items-center gap-1 rounded-full bg-[var(--fin-soft)] py-1 pl-3 pr-1 text-[11px] font-bold text-[var(--fin-ink)]">
    <span className="truncate">{etiqueta}</span>
    {alQuitar && (
      <button
        onClick={alQuitar}
        aria-label={`Quitar filtro: ${etiqueta}`}
        className="rounded-full p-0.5 text-[var(--fin-ink-soft)] hover:bg-[var(--fin-line)] hover:text-[var(--fin-ink)]"
      >
        <X className="h-3 w-3" />
      </button>
    )}
  </span>
);

const UsoPorApp: React.FC<{
  uso: UsoApp[];
  dias: number;
  setDias: (dias: number) => void;
  app: GrupoApp | null;
  setApp: (app: GrupoApp | null) => void;
  parcial: boolean;
}> = ({ uso, dias, setDias, app, setApp, parcial }) => (
  <section className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-extrabold text-[var(--fin-ink)]">Quién usa cada app</h3>
      <div className="flex rounded-xl border border-[var(--fin-line)] p-0.5">
        {RANGOS_USO.map((r) => (
          <button
            key={r.dias}
            onClick={() => setDias(r.dias)}
            aria-pressed={dias === r.dias}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
              dias === r.dias ? 'bg-[var(--fin-soft)] text-[var(--fin-ink)]' : 'text-[var(--fin-ink-faint)]'
            }`}
          >
            {r.etiqueta}
          </button>
        ))}
      </div>
    </div>

    <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
      {uso.map((u) => (
        <button
          key={u.grupo}
          onClick={() => setApp(app === u.grupo ? null : u.grupo)}
          aria-pressed={app === u.grupo}
          title={app === u.grupo ? 'Quitar el filtro' : `Ver solo ${NOMBRE_GRUPO_APP[u.grupo]}`}
          className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-colors ${
            app === u.grupo
              ? 'border-[var(--fin-ink-faint)] bg-[var(--fin-soft)]'
              : 'border-[var(--fin-line)] bg-[var(--fin-bg-soft)] hover:bg-[var(--fin-soft)]'
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">{NOMBRE_GRUPO_APP[u.grupo]}</p>
          <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[var(--fin-ink)]">
            {formatoNumero(u.personas)}
            <span className="ml-1 text-[11px] font-semibold text-[var(--fin-ink-soft)]">{u.personas === 1 ? 'persona' : 'personas'}</span>
          </p>
          <p className="text-[11px] text-[var(--fin-ink-soft)]">{plural(u.aperturas, 'apertura', 'aperturas')}</p>
          {u.versiones.length > 0 && (
            <p className="mt-1 w-full truncate text-[10px] tabular-nums text-[var(--fin-ink-faint)]" title="Versión (personas)">
              {u.versiones.map((v) => `v${v.version} (${v.personas})`).join(' · ')}
            </p>
          )}
        </button>
      ))}
    </div>

    <p className="mt-3 text-[11px] leading-relaxed text-[var(--fin-ink-faint)]">
      Una persona que usa dos apps cuenta en las dos. La versión es la de su último uso. La app de Play Store anota sus
      aperturas y su versión desde v12.6.0; las personas con una versión anterior solo aparecen cuando usan algo del servidor
      (el asesor, los pagos, los atajos).
      {parcial && ' Hubo demasiados eventos y el conteo es aproximado.'}
    </p>
  </section>
);

const FallosFrecuentes: React.FC<{
  fallos: FalloFrecuente[];
  elegido: EventoExacto | null;
  alElegir: (f: FalloFrecuente) => void;
}> = ({ fallos, elegido, alElegir }) => (
  <section className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 shadow-sm">
    <h3 className="text-sm font-extrabold text-[var(--fin-ink)]">Lo que más falla · últimas 24 h</h3>
    {fallos.length === 0 ? (
      <p className="mt-2 text-xs text-[var(--fin-ink-soft)]">Nada falló en las últimas 24 horas. 🎉</p>
    ) : (
      <ol className="mt-2 space-y-1">
        {fallos.map((f, i) => {
          const x = explicarEvento({ tipo: 'error', origen: f.origen, accion: f.accion, ruta: f.ruta, estado: f.estado });
          const activo = elegido?.accion === f.accion && elegido.ruta === f.ruta;
          return (
            <li key={`${f.accion}|${f.ruta ?? ''}`}>
              <button
                onClick={() => alElegir(f)}
                aria-pressed={activo}
                title="Ver solo estos fallos"
                className={`flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-xs transition-colors ${
                  activo ? 'bg-[var(--fin-soft)]' : 'hover:bg-[var(--fin-bg-soft)]'
                }`}
              >
                <span className="mt-0.5 w-4 shrink-0 text-right font-bold tabular-nums text-[var(--fin-ink-faint)]">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-bold text-[var(--fin-ink)]">{x.titulo}</span>
                    {f.estado !== null && (
                      <span className="rounded-full bg-red-500/10 px-1.5 text-[10px] font-bold tabular-nums text-red-600 dark:text-red-400">{f.estado}</span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[var(--fin-ink-soft)]">
                    {plural(f.veces, 'vez', 'veces')} · {f.personas > 0 ? plural(f.personas, 'persona', 'personas') : 'sin sesión'} · {hace(f.ultimo)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    )}
  </section>
);

const Contador: React.FC<{ etiqueta: string; valor: number | null; alerta?: boolean }> = ({ etiqueta, valor, alerta }) => (
  <div className="rounded-2xl border border-[var(--fin-line)] bg-[var(--fin-card)] px-4 py-3">
    <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">{etiqueta}</p>
    <p className={`mt-0.5 text-xl font-extrabold tabular-nums ${alerta ? 'text-red-600 dark:text-red-400' : 'text-[var(--fin-ink)]'}`}>
      {formatoNumero(valor)}
    </p>
  </div>
);

const Vacio: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex h-32 flex-col items-center justify-center px-4 text-center text-xs text-[var(--fin-ink-faint)]">
    <History className="mb-2 h-7 w-7 opacity-40" />
    <p>{children}</p>
  </div>
);

const FilaEvento: React.FC<{ e: EventoRegistro }> = ({ e }) => {
  const [abierta, setAbierta] = useState(false);
  const esFallo = e.tipo === 'error';
  const x = explicarEvento(e);

  return (
    <li className="text-xs">
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        className="flex w-full items-start gap-3 rounded-xl px-1 py-2.5 text-left transition-colors hover:bg-[var(--fin-bg-soft)]"
      >
        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${esFallo ? 'bg-red-500' : 'bg-emerald-500'}`} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-bold text-[var(--fin-ink)]">{x.titulo}</span>
            {e.veces > 1 && (
              <span
                title={`Pasó ${e.veces} veces seguidas`}
                className="rounded-full bg-[var(--fin-soft)] px-1.5 text-[10px] font-bold text-[var(--fin-ink-soft)]"
              >
                ×{e.veces}
              </span>
            )}
            {e.estado !== null && esFallo && (
              <span className="rounded-full bg-red-500/10 px-1.5 text-[10px] font-bold tabular-nums text-red-600 dark:text-red-400">{e.estado}</span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-[var(--fin-ink-soft)]">
            {e.usuario_email ?? 'Sin sesión'}
            {' · '}
            {lugarCorto(e)}
            {e.version_app && !e.version_app.startsWith('api-') ? ` · v${e.version_app}` : ''}
            {e.duracion_ms !== null ? ` · ${e.duracion_ms} ms` : ''}
          </span>
          {esFallo && e.detalle && !abierta && (
            <span className="mt-0.5 block truncate text-[11px] text-red-600/80 dark:text-red-400/80">{e.detalle}</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[10px] tabular-nums text-[var(--fin-ink-faint)]">
          {fecha(e.creado_en)}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierta ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {abierta && <DetalleEvento e={e} x={x} />}
    </li>
  );
};

/**
 * Desde v12.7.0 el servidor guarda la versión de la app; si la app no la dijo,
 * la suya con «api-» delante. Antes guardaba siempre la del servidor, sin marca:
 * esas filas viejas no traen `dispositivo`.
 */
const etiquetaVersion = (e: EventoRegistro): [string, string] => {
  const version = e.version_app ?? '';
  if (version.startsWith('api-')) return ['Versión del servidor', `v${version.slice(4)} (la app no dijo la suya)`];
  if (e.origen === 'servidor' && !e.dispositivo) return ['Versión del servidor', `v${version}`];
  return ['Versión de la app', `v${version}`];
};

const DetalleEvento: React.FC<{ e: EventoRegistro; x: ExplicacionEvento }> = ({ e, x }) => {
  const esFallo = e.tipo === 'error';
  const datos: [string, React.ReactNode][] = [
    ['Quién', e.usuario_email ?? 'Nadie con sesión iniciada'],
    ['Cuándo', fechaLarga(e.creado_en)],
    ['Desde', lugarLargo(e)],
    ['Lo anotó', anotadoPor(e)],
  ];
  if (e.version_app) datos.push(etiquetaVersion(e));
  if (e.duracion_ms !== null) datos.push(['Tiempo de respuesta', duracionLegible(e.duracion_ms)]);
  if (e.veces > 1) datos.push(['Repeticiones', `${e.veces} veces seguidas (se juntan en una fila para no llenar el registro)`]);
  if (e.estado !== null) datos.push(['Resultado', `${e.estado} · ${nombreEstado(e.estado)}`]);

  return (
    <div className="mb-3 ml-6 mr-1 space-y-3 rounded-2xl border border-[var(--fin-line)] bg-[var(--fin-bg-soft)] p-4 text-[12px] leading-relaxed">
      <section>
        <h4 className="text-[10px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">Qué pasó</h4>
        <p className="mt-0.5 text-[var(--fin-ink)]">{x.queHizo}</p>
      </section>

      {esFallo && x.queSignifica && (
        <section>
          <h4 className="text-[10px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">Qué significa</h4>
          <p className="mt-0.5 text-[var(--fin-ink)]">{x.queSignifica}</p>
        </section>
      )}

      {e.detalle && (
        <section>
          <h4 className="text-[10px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">
            {esFallo ? 'Mensaje del error' : 'Detalle'}
          </h4>
          <pre className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[var(--fin-card)] p-2.5 font-mono text-[11px] text-[var(--fin-ink-soft)]">
            {e.detalle}
          </pre>
        </section>
      )}

      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
        {datos.map(([etiqueta, valor]) => (
          <React.Fragment key={etiqueta}>
            <dt className="font-semibold text-[var(--fin-ink-faint)]">{etiqueta}</dt>
            <dd className="text-[var(--fin-ink)]">{valor}</dd>
          </React.Fragment>
        ))}
      </dl>

      <section className="border-t border-[var(--fin-line)] pt-2.5">
        <h4 className="text-[10px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">Para buscarlo en el código</h4>
        <p className="mt-1 break-all font-mono text-[11px] text-[var(--fin-ink-soft)]">
          {e.accion}
          {e.ruta ? ` — ${e.ruta}` : ''}
        </p>
      </section>
    </div>
  );
};
