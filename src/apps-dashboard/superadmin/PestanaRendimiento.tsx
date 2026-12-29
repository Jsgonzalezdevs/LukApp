import React from 'react';
import { Download, FileCode2, Gauge, Loader2, RefreshCw } from 'lucide-react';
import {
  type Calificacion,
  type EstadisticaMetrica,
  type GrupoDispositivo,
  type MetricaWeb,
  type MetricasP75,
  UMBRALES,
  calificar,
} from '../../lib/rendimientoWeb';
import { RANGOS, formatearFechaCorta, safeNum, safeNumDesconocido } from './formato';
import { GraficaBarrasUnificada } from './GraficaBarrasUnificada';
import type { RendimientoAdmin } from './rendimiento';

const DISPOSITIVOS: Array<{ clave: GrupoDispositivo; texto: string }> = [
  { clave: 'movil', texto: 'Celular' },
  { clave: 'escritorio', texto: 'Computador' },
  { clave: 'tablet', texto: 'Tableta' },
  { clave: 'todos', texto: 'Todos' },
];

const SUPERFICIES: Record<string, string> = { portada: 'Portada', app: 'App', blog: 'Blog' };

/** Por debajo de esto un p75 cambia mucho con una sola visita lenta. */
const MUESTRAS_CONFIABLES = 30;

const decimal = (valor: number, decimales: number) =>
  valor.toLocaleString('es-CO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

const formatearMetrica = (metrica: MetricaWeb, valor: number | null | undefined): string => {
  if (valor === null || valor === undefined) return '—';
  if (metrica === 'CLS') return decimal(valor, 2);
  if (metrica === 'JS') return `${safeNum(Math.round(valor))} KB`;
  if (metrica === 'INP' || valor < 1000) return `${safeNum(Math.round(valor))} ms`;
  return `${decimal(valor / 1000, 1)} s`;
};

const kb = (bytes: number) => `${decimal(bytes / 1024, 1)} KB`;

const NOTA: Record<Calificacion, { texto: string; clase: string; barra: string }> = {
  buena: { texto: 'Bueno', clase: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', barra: 'bg-emerald-500' },
  mejorable: { texto: 'Mejorable', clase: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', barra: 'bg-amber-500' },
  mala: { texto: 'Malo', clase: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', barra: 'bg-rose-500' },
};

const DESCRIPCION: Record<MetricaWeb, { titulo: string; que: string }> = {
  LCP: { titulo: 'LCP · Carga', que: 'Cuánto tarda en verse lo principal de la pantalla.' },
  CLS: { titulo: 'CLS · Saltos', que: 'Cuánto se mueve el contenido mientras carga. 0 es nada.' },
  INP: { titulo: 'INP · Respuesta', que: 'Cuánto tarda en reaccionar a un toque.' },
  JS: { titulo: 'JS descargado', que: 'KB comprimidos de JavaScript que bajaron de la red al abrir. Se cuenta desde la v12.20.4.' },
  FCP: { titulo: 'FCP · Primer pintado', que: 'Cuándo aparece lo primero en pantalla.' },
  TTFB: { titulo: 'TTFB · Servidor', que: 'Cuánto tarda en llegar el primer byte.' },
};

const textoUmbral = (metrica: MetricaWeb): string | null => {
  if (metrica === 'JS') return null;
  const [bueno, malo] = UMBRALES[metrica];
  return `Bueno ≤ ${formatearMetrica(metrica, bueno)} · Malo > ${formatearMetrica(metrica, malo)}`;
};

const Insignia: React.FC<{ metrica: MetricaWeb; valor: number | null }> = ({ metrica, valor }) => {
  const nota = valor === null ? null : calificar(metrica, valor);
  if (!nota) return null;
  return <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${NOTA[nota].clase}`}>{NOTA[nota].texto}</span>;
};

const TarjetaMetrica: React.FC<{ metrica: MetricaWeb; dato: EstadisticaMetrica | null; compacta?: boolean }> = ({ metrica, dato, compacta }) => {
  const umbral = textoUmbral(metrica);
  const total = dato ? dato.buenas + dato.mejorables + dato.malas : 0;
  return (
    <div className={`rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] shadow-sm ${compacta ? 'p-4' : 'p-5'}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">{DESCRIPCION[metrica].titulo}</p>
        <Insignia metrica={metrica} valor={dato?.p75 ?? null} />
      </div>
      <p className={`mt-2 font-extrabold tabular-nums tracking-tight ${compacta ? 'text-2xl' : 'text-3xl'}`}>
        {formatearMetrica(metrica, dato?.p75)}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-[var(--fin-ink-faint)]">{DESCRIPCION[metrica].que}</p>
      {dato && total > 0 && (
        <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-[var(--fin-soft)]" aria-label={`${dato.buenas} buenas, ${dato.mejorables} mejorables, ${dato.malas} malas`}>
          <div className={NOTA.buena.barra} style={{ width: `${(dato.buenas / total) * 100}%` }} />
          <div className={NOTA.mejorable.barra} style={{ width: `${(dato.mejorables / total) * 100}%` }} />
          <div className={NOTA.mala.barra} style={{ width: `${(dato.malas / total) * 100}%` }} />
        </div>
      )}
      <p className="mt-2 text-[10px] text-[var(--fin-ink-faint)]">
        {dato ? `${safeNum(dato.muestras)} ${dato.muestras === 1 ? 'carga' : 'cargas'} · mediana ${formatearMetrica(metrica, dato.mediana)}` : 'Sin medidas'}
        {umbral && !compacta && <><br />{umbral}</>}
      </p>
    </div>
  );
};

const COLUMNAS_TABLA: MetricaWeb[] = ['LCP', 'CLS', 'INP', 'JS'];

const TablaP75: React.FC<{ titulo: string; filas: Array<{ clave: string; etiqueta: string; vistas: number; p75: MetricasP75 }>; vacio: string }> = ({ titulo, filas, vacio }) => (
  <div className="min-w-0 rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 shadow-sm">
    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">{titulo}</h3>
    {filas.length === 0 ? (
      <p className="py-6 text-center text-sm text-[var(--fin-ink-faint)]">{vacio}</p>
    ) : (
      <div className="mt-3 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-[var(--fin-ink-faint)]">
              <th className="py-2 pr-3 font-bold" />
              <th className="py-2 pr-3 text-right font-bold">Cargas</th>
              {COLUMNAS_TABLA.map((m) => <th key={m} className="py-2 pr-3 text-right font-bold">{m} p75</th>)}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => (
              <tr key={fila.clave} className="border-t border-[var(--fin-line)]/60">
                <td className="py-2 pr-3 font-bold">{fila.etiqueta}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-[var(--fin-ink-soft)]">{safeNum(fila.vistas)}</td>
                {COLUMNAS_TABLA.map((m) => (
                  <td key={m} className="py-2 pr-3 text-right tabular-nums">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      {formatearMetrica(m, fila.p75[m])}
                      {fila.p75[m] !== null && calificar(m, fila.p75[m]!) && (
                        <span className={`h-1.5 w-1.5 rounded-full ${NOTA[calificar(m, fila.p75[m]!)!].barra}`} />
                      )}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);

const TarjetaBuild: React.FC<{ r: RendimientoAdmin }> = ({ r }) => {
  const { build, errorBuild } = r;
  return (
    <div className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <FileCode2 className="h-4 w-4 text-[var(--fin-ink-soft)]" />
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">
          Peso del JS inicial {build ? `· build v${build.version}` : ''}
        </h3>
      </div>
      {!build ? (
        <p className="mt-3 text-sm text-[var(--fin-ink-faint)]">{errorBuild ?? 'Cargando…'}</p>
      ) : (
        <>
          <p className="mt-2 text-3xl font-extrabold tabular-nums tracking-tight">{kb(build.jsInicial.brotli)}</p>
          <p className="mt-1 text-[11px] leading-snug text-[var(--fin-ink-faint)]">
            Lo que el navegador baja (brotli) antes de poder mostrar algo: {build.jsInicial.archivos.length} archivos,{' '}
            {kb(build.jsInicial.gzip)} en gzip y {kb(build.jsInicial.bytes)} sin comprimir, que es lo que el teléfono tiene que leer y ejecutar.
          </p>
          <ul className="mt-3 space-y-1 text-xs">
            {build.jsInicial.archivos.map((archivo) => (
              <li key={archivo.archivo} className="flex items-center justify-between gap-3">
                <span className="truncate font-mono text-[11px] text-[var(--fin-ink-soft)]">{archivo.archivo.replace(/^assets\//, '')}</span>
                <span className="shrink-0 tabular-nums">
                  {kb(archivo.brotli)} <span className="text-[var(--fin-ink-faint)]">/ {kb(archivo.bytes)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--fin-line)]/60 pt-3 text-[11px]">
            <div>
              <p className="font-bold text-[var(--fin-ink-soft)]">CSS inicial</p>
              <p className="tabular-nums">{kb(build.cssInicial.brotli)}</p>
            </div>
            <div>
              <p className="font-bold text-[var(--fin-ink-soft)]">HTML</p>
              <p className="tabular-nums">{build.html ? kb(build.html.brotli) : '—'}</p>
            </div>
            <div>
              <p className="font-bold text-[var(--fin-ink-soft)]">JS diferido</p>
              <p className="tabular-nums">{kb(build.jsDiferido.gzip)} gzip · {build.jsDiferido.archivos} arch.</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const FALTA_PLAY: Record<string, string> = {
  GOOGLE_PLAY_BUCKET_REPORTES: 'Falta GOOGLE_PLAY_BUCKET_REPORTES en Render. Cópialo en Play Console → Descargar informes → Estadísticas → «Copiar URI de Cloud Storage» (empieza por gs://pubsite_prod_rev_).',
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: 'Falta GOOGLE_PLAY_SERVICE_ACCOUNT_JSON en Render: es la misma cuenta de servicio de los cobros de Google Play.',
};

const TarjetaPlay: React.FC<{ r: RendimientoAdmin }> = ({ r }) => {
  const { play, cargandoPlay, errorPlay, cargarPlay, itemsPlay, sumaPlay } = r;
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold tracking-tight">Google Play</h3>
          <p className="text-[11px] text-[var(--fin-ink-soft)]">Del reporte oficial de instalaciones. Google lo publica con 3 a 7 días de retraso.</p>
        </div>
        <button
          type="button"
          onClick={() => void cargarPlay(true)}
          disabled={cargandoPlay}
          aria-label="Volver a leer Google Play"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--fin-ink-soft)] transition-colors hover:bg-[var(--fin-soft)] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${cargandoPlay ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {errorPlay && (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
          {errorPlay}
        </div>
      )}

      {!play && cargandoPlay && (
        <div className="flex h-24 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--fin-ink-faint)]" /></div>
      )}

      {play && !play.configurado && (
        <div className="rounded-2xl border border-[var(--fin-line)] bg-[var(--fin-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--fin-ink-soft)]">
          <p className="font-bold text-[var(--fin-ink)]">Conecta los reportes de Google Play para ver las descargas.</p>
          <p className="mt-1">{FALTA_PLAY[play.falta] ?? `Falta ${play.falta}.`}</p>
          <p className="mt-1">La cuenta de servicio necesita, en Play Console → Usuarios y permisos, el permiso global «Ver información de la app y descargar informes masivos».</p>
        </div>
      )}

      {play?.configurado && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">Descargas totales</p>
              <p className="mt-2 text-4xl font-extrabold tabular-nums tracking-tight">{safeNumDesconocido(play.totalUsuarios)}</p>
              <p className="mt-1 text-[11px] text-[var(--fin-ink-faint)]">
                Personas distintas que la han instalado{play.ultimaFecha ? `, al ${formatearFechaCorta(play.ultimaFecha)}` : ''}.
              </p>
            </div>
            <div className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">Últimos 30 días del reporte</p>
              <p className="mt-2 text-4xl font-extrabold tabular-nums tracking-tight">{safeNum(sumaPlay.instalaciones)}</p>
              <p className="mt-1 text-[11px] text-[var(--fin-ink-faint)]">instalaciones · {safeNum(sumaPlay.desinstalaciones)} desinstalaciones</p>
            </div>
            <div className="rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--fin-ink-soft)]">Dispositivos activos</p>
              <p className="mt-2 text-4xl font-extrabold tabular-nums tracking-tight">{safeNumDesconocido(play.dispositivosActivos)}</p>
              <p className="mt-1 text-[11px] text-[var(--fin-ink-faint)]">Con LukApp instalada y usados hace poco.</p>
            </div>
          </div>
          <GraficaBarrasUnificada
            titulo="Instalaciones por día"
            subtitulo={play.archivos.length ? `Fuente: ${play.archivos.map((a) => a.split('/').pop()).join(', ')}` : undefined}
            icono={<Download className="h-4 w-4 text-[var(--fin-ink-soft)]" />}
            items={itemsPlay}
            vacio="El reporte todavía no trae instalaciones. Si la app es nueva en la tienda, Google tarda unos días en generarlo."
            unidad={['instalación', 'instalaciones']}
            unidadSecundaria={['desinstalación', 'desinstalaciones']}
          />
        </>
      )}
    </div>
  );
};

export const PestanaRendimiento: React.FC<{ r: RendimientoAdmin }> = ({ r }) => {
  const { rango, setRango, dispositivo, setDispositivo, web, grupo, cargandoWeb, errorWeb, fetchRendimiento } = r;
  const nombreDispositivo = DISPOSITIVOS.find((d) => d.clave === dispositivo)?.texto.toLowerCase() ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
            <Gauge className="h-6 w-6" /> Rendimiento real
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-[var(--fin-ink-soft)]">
            Medido en el dispositivo de quienes abren LukApp en la web, no en un laboratorio. Cada número es el p75:
            3 de cada 4 cargas fueron igual o mejores. Sin cuentas, IP ni cookies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-xl bg-[var(--fin-soft)] p-1">
            {RANGOS.map((opcion) => (
              <button
                key={opcion.dias}
                type="button"
                onClick={() => setRango(opcion.dias)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  rango === opcion.dias ? 'bg-[var(--fin-card)] text-[var(--fin-ink)] shadow-sm' : 'text-[var(--fin-ink-soft)] hover:text-[var(--fin-ink)]'
                }`}
              >
                {opcion.texto}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={fetchRendimiento}
            aria-label="Actualizar rendimiento"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--fin-ink-soft)] transition-colors hover:bg-[var(--fin-soft)]"
          >
            <RefreshCw className={`h-4 w-4 ${cargandoWeb ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dispositivo">
        {DISPOSITIVOS.map((opcion) => (
          <button
            key={opcion.clave}
            type="button"
            aria-pressed={dispositivo === opcion.clave}
            onClick={() => setDispositivo(opcion.clave)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
              dispositivo === opcion.clave ? 'bg-purple-600 text-white' : 'bg-[var(--fin-soft)] text-[var(--fin-ink-soft)] hover:text-[var(--fin-ink)]'
            }`}
          >
            {opcion.texto}
            {web && <span className="ml-1.5 tabular-nums opacity-70">{safeNum(web.resumen.porDispositivo[opcion.clave].vistas)}</span>}
          </button>
        ))}
      </div>

      {errorWeb && (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
          {errorWeb}
        </div>
      )}

      {web?.migracionPendiente && (
        <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-800 dark:text-amber-200">
          Falta aplicar en Supabase la migración <code>20261206120000_rendimiento_web.sql</code>. Hasta entonces las medidas se pierden.
        </div>
      )}

      {cargandoWeb && !web ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[var(--fin-ink-faint)]" /></div>
      ) : grupo && (
        <>
          {grupo.vistas === 0 ? (
            <p className="rounded-2xl border border-dashed border-[var(--fin-line)] px-4 py-6 text-center text-sm text-[var(--fin-ink-soft)]">
              Todavía no hay medidas de {nombreDispositivo} en este rango. Llegan cuando alguien abre la web y después cierra o cambia de pestaña.
            </p>
          ) : grupo.vistas < MUESTRAS_CONFIABLES && (
            <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-200">
              Solo {grupo.vistas} {grupo.vistas === 1 ? 'carga medida' : 'cargas medidas'}: tómalo como pista, no como veredicto. Con {MUESTRAS_CONFIABLES} o más el p75 ya no lo mueve una sola visita lenta.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(['LCP', 'CLS', 'INP', 'JS'] as const).map((m) => <TarjetaMetrica key={m} metrica={m} dato={grupo.metricas[m]} />)}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {(['FCP', 'TTFB'] as const).map((m) => <TarjetaMetrica key={m} metrica={m} dato={grupo.metricas[m]} compacta />)}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <TablaP75
              titulo="Por pantalla"
              filas={grupo.porSuperficie.map((s) => ({ clave: s.superficie, etiqueta: SUPERFICIES[s.superficie] ?? s.superficie, vistas: s.vistas, p75: s.p75 }))}
              vacio="Sin medidas todavía."
            />
            <TablaP75
              titulo="Por versión · para comparar antes y después"
              filas={grupo.porVersion.map((v) => ({ clave: v.version, etiqueta: `v${v.version}`, vistas: v.vistas, p75: v.p75 }))}
              vacio="Sin medidas todavía."
            />
          </div>
          {web?.truncado && (
            <p className="text-[11px] text-[var(--fin-ink-faint)]">Hay más medidas de las que se leen de una vez: estos números son de las primeras 200 000 filas del rango.</p>
          )}
        </>
      )}

      <TarjetaBuild r={r} />
      <TarjetaPlay r={r} />
    </div>
  );
};
