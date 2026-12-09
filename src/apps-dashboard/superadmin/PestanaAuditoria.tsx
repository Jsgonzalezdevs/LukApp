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
} from 'lucide-react';
import { type AuditoriaAdmin } from './auditoria';
import {
  type EventoRegistro,
  type OrigenEvento,
  type TipoEvento,
  useRegistroEventos,
} from './registroEventos';
import {
  anotadoPor,
  duracionLegible,
  explicarEvento,
  type ExplicacionEvento,
  lugarCorto,
  lugarLargo,
  nombreEstado,
} from './explicarEvento';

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

export const PestanaAuditoria: React.FC<{ a: AuditoriaAdmin }> = ({ a }) => {
  const [seccion, setSeccion] = useState<Seccion>('seguridad');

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

      {seccion === 'seguridad' && <ListaSeguridad a={a} />}
      {seccion === 'actividad' && <ListaEventos key="actividad" tipo="actividad" />}
      {seccion === 'fallos' && <ListaEventos key="fallos" tipo="error" />}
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

const ListaEventos: React.FC<{ tipo: TipoEvento }> = ({ tipo }) => {
  const [origen, setOrigen] = useState<OrigenEvento | null>(null);
  const [buscar, setBuscar] = useState('');
  const r = useRegistroEventos(tipo, origen, buscar);
  const esFallo = tipo === 'error';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--fin-ink-soft)]">
          {esFallo
            ? 'Peticiones rechazadas, errores de JavaScript y pantallas caídas. Se guardan 90 días.'
            : 'Lo que guarda, edita o elimina cada persona, y cuándo entra o sale. Sin montos ni descripciones. Se guarda 30 días.'}
          {' '}Toca cualquiera para ver la explicación.
        </p>
        <BotonActualizar cargando={r.cargando} onClick={() => void r.recargar()} />
      </div>

      {r.resumen && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Contador etiqueta="Fallos últimas 24 h" valor={r.resumen.errores24h} alerta={(r.resumen.errores24h ?? 0) > 0} />
          <Contador etiqueta="Acciones últimas 24 h" valor={r.resumen.actividad24h} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fin-ink-faint)]" />
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar por correo, acción o mensaje..."
            className="w-full rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] py-2 pl-8 pr-3 text-base text-[var(--fin-ink)] outline-none sm:text-sm focus:border-[var(--fin-ink-faint)]"
          />
        </label>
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
          <Vacio>{esFallo ? 'Sin fallos registrados.' : 'Todavía no hay actividad registrada.'}</Vacio>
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
            {e.version_app ? ` · v${e.version_app}` : ''}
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

const DetalleEvento: React.FC<{ e: EventoRegistro; x: ExplicacionEvento }> = ({ e, x }) => {
  const esFallo = e.tipo === 'error';
  const datos: [string, React.ReactNode][] = [
    ['Quién', e.usuario_email ?? 'Nadie con sesión iniciada'],
    ['Cuándo', fechaLarga(e.creado_en)],
    ['Desde', lugarLargo(e)],
    ['Lo anotó', anotadoPor(e)],
  ];
  // En las filas del servidor es la versión del servidor, no la de la app de la persona.
  if (e.version_app) datos.push([e.origen === 'servidor' ? 'Versión del servidor' : 'Versión de la app', `v${e.version_app}`]);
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
