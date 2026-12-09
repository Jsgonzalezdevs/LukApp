import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Copy, Download, Info, KeyRound, Plus, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { apiUrl } from '../../../lib/api';
import { obtenerSupabase } from '../data/supabase';
import { type LlaveAtajo, llavesRevocadasEnUso } from '../lib/llavesAtajo';

/**
 * Los atajos firmados que sirve la propia web (public/atajos). Salen de
 * scripts/atajos/generar_atajos.py: los de iCloud se editaban a mano y dos
 * quedaron rotos sin que nadie lo notara (uno apuntaba a un servidor que no
 * existe y el de Nequi nunca guardaba). El archivo se llama como el atajo
 * porque el iPhone lo importa con ese nombre.
 */
const urlAtajo = (nombre: string): string => `/atajos/${encodeURIComponent(nombre)}.shortcut`;

type TipoAtajo = 'bancolombia' | 'nequi' | 'applepay' | 'manual';

interface GuiaAtajo {
  titulo: string;
  archivo: string;
  resumen: string;
  requisito: string;
  pasos: React.ReactNode[];
}

const GUIAS: Record<TipoAtajo, GuiaAtajo> = {
  bancolombia: {
    titulo: 'Bancolombia',
    archivo: 'LukApp Bancolombia',
    resumen: 'Lee el SMS de cada compra, pago o transferencia y lo anota con su categoría.',
    requisito: 'iPhone · iOS 27 o posterior (con iOS anterior, mira el último paso)',
    pasos: [
      <>Trae su propio disparador: al añadirlo, permite que se ejecute con los <strong>mensajes que dicen Bancolombia</strong>. No tienes que crear ninguna automatización.</>,
      <>Con cada SMS te llega «✅ Anotado en LukApp». Si un aviso no se puede leer, el atajo te pregunta monto, categoría y lugar.</>,
      <>Solo sale del teléfono un mensaje que dice «Bancolombia»; los códigos, las promociones y las conversaciones se ignoran.</>,
      <>¿iOS anterior o no se dispara solo? <strong>Atajos → Automatización → + → Mensaje</strong>, contiene <code>Bancolombia</code>, <strong>Ejecutar de inmediato</strong> y la acción <strong>Ejecutar atajo → LukApp Bancolombia</strong> con <strong>Entrada del atajo</strong>.</>,
    ],
  },
  nequi: {
    titulo: 'Nequi',
    archivo: 'LukApp Nequi',
    resumen: 'Convierte los avisos de pagos y plata recibida de Nequi en movimientos.',
    requisito: 'iPhone · iOS 27 o posterior',
    pasos: [
      <>Al añadirlo, permite que se ejecute con las <strong>notificaciones de Nequi Colombia</strong>.</>,
      <>Las promociones y los códigos de Nequi se ignoran solos; solo entran pagos y plata recibida confirmados.</>,
      <>Si creaste una cuenta cuyo nombre incluye <strong>Nequi</strong>, el movimiento queda en esa cuenta.</>,
    ],
  },
  applepay: {
    titulo: 'Apple Pay',
    archivo: 'LukApp Apple Pay',
    resumen: 'Cada pago con Apple Pay entra con su comercio y su monto.',
    requisito: 'iPhone con Apple Pay · iOS 27 o posterior',
    pasos: [
      <>Al añadirlo, permite que se ejecute con las <strong>transacciones de Wallet</strong>.</>,
      <>Paga con Apple Pay: en segundos te llega «✅ Anotado en LukApp».</>,
      <>Si también usas el de Bancolombia o el de Nequi, el mismo pago se anota una sola vez.</>,
    ],
  },
  manual: {
    titulo: 'Registro rápido',
    archivo: 'LukApp Anotar',
    resumen: 'Anota cualquier gasto en tres toques: monto, categoría y lugar.',
    requisito: 'iPhone · funciona con Siri, el widget o el botón de acción',
    pasos: [
      <>Ejecútalo desde Atajos, con «Oye Siri, LukApp Anotar» o ponlo en tu pantalla de inicio.</>,
      <>Elige <strong>💰 Ingreso</strong> como categoría para anotar plata que entra; <strong>✍️ Otra</strong> para una categoría tuya.</>,
    ],
  },
};

/** Fecha corta, sin hora: es de un vistazo, no un registro exacto. */
const fechaCorta = (iso: string): string =>
  new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

/** El botón de copiar de esta pantalla: mismo icono, mismo aviso de "listo". */
const BotonCopiar: React.FC<{ valor: string; etiqueta: string }> = ({ valor, etiqueta }) => {
  const [copiado, setCopiado] = useState(false);
  const [fallo, setFallo] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setFallo(false);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
      setFallo(true);
    }
  };

  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void copiar()}
        className="flex shrink-0 items-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-3 py-2 text-[13px] font-semibold text-[var(--fin-ink)] transition-colors hover:bg-[var(--fin-card-hover)]"
        aria-label={`Copiar ${etiqueta}`}
      >
        {copiado ? (
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
        )}
        {copiado ? 'Copiado' : 'Copiar'}
      </button>
      {fallo ? (
        <span role="alert" className="max-w-40 text-right text-[11px] text-[var(--fin-out)]">
          No se pudo copiar. Mantén pulsado el texto para copiarlo.
        </span>
      ) : null}
    </span>
  );
};

/**
 * Configuración del Atajo de iOS: la llave autentica el teléfono sin exponer
 * la sesión normal de LukApp. El servidor conserva solo su hash.
 */
export const PanelAtajos: React.FC = () => {
  const [llaves, setLlaves] = useState<LlaveAtajo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [tipoAtajo, setTipoAtajo] = useState<TipoAtajo>('bancolombia');
  const [nueva, setNueva] = useState<{ llave: string; pista: string } | null>(null);

  const conToken = useCallback(async <T,>(hacer: (token: string) => Promise<T>): Promise<T> => {
    const cliente = obtenerSupabase();
    const session = cliente ? (await cliente.auth.getSession()).data.session : null;
    if (!session?.access_token) throw new Error('Sesión no disponible');
    return hacer(session.access_token);
  }, []);

  const cargar = useCallback(() => {
    conToken(async (token) => {
      const res = await fetch(apiUrl('/api/atajos/llave'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('No se pudieron cargar las llaves');
      const data = await res.json();
      setLlaves(data.llaves ?? []);
    }).catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron cargar las llaves'));
  }, [conToken]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const crear = async () => {
    setCreando(true);
    setError(null);
    try {
      await conToken(async (token) => {
        const res = await fetch(apiUrl('/api/atajos/llave'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ etiqueta: 'Mi iPhone' }),
        });
        if (!res.ok) throw new Error('No se pudo crear la llave');
        const data = await res.json();
        setNueva({ llave: data.llave, pista: data.pista });
      });
      cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la llave');
    } finally {
      setCreando(false);
    }
  };

  const revocar = async (id: string) => {
    setError(null);
    try {
      await conToken(async (token) => {
        const res = await fetch(apiUrl('/api/atajos/revocar'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ id }),
        });
        if (!res.ok) throw new Error('No se pudo revocar la llave');
      });
      cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo revocar la llave');
    }
  };

  const vivas = (llaves ?? []).filter((l) => !l.revocada_en);
  const revocadasEnUso = llavesRevocadasEnUso(llaves ?? []);
  const guia = GUIAS[tipoAtajo];
  const urlEndpoint = apiUrl('/api/atajo/movimiento');

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="px-1">
        <h2 className="text-[20px] font-semibold tracking-tight text-[var(--fin-ink)]">Conecta tu iPhone</h2>
        <p className="mt-1 text-[14px] text-[var(--fin-ink-soft)]">Tus pagos de Bancolombia, Nequi y Apple Pay entran solos. Se configura una sola vez.</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-[var(--fin-r-card)] bg-[var(--fin-out-bg)] px-4 py-3 text-[13px] text-[var(--fin-out-ink)]">{error}</p>
      ) : null}

      {revocadasEnUso.length > 0 ? (
        <div role="status" className="flex gap-3 rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] px-4 py-3 text-[13px] text-[var(--fin-warn-ink)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold">Un atajo sigue usando una llave que revocaste</p>
            <p className="mt-1 leading-relaxed">
              El {fechaCorta(revocadasEnUso[0]!.usada_en!)} tu iPhone intentó anotar un movimiento con la llave{' '}
              {revocadasEnUso.map((l) => `···${l.pista}`).join(', ')} y no se guardó. Vuelve a añadir tus atajos en el paso 2 con una llave vigente; si no la tienes guardada, crea otra.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex gap-3 rounded-[var(--fin-r-card)] border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 sm:gap-4 sm:p-5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fin-soft)] text-[14px] font-bold text-[var(--fin-accent)]">1</span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--fin-ink)]"><KeyRound className="h-4 w-4" aria-hidden="true" /> Tu llave de conexión</h3>
          {llaves === null ? (
            <div className="mt-3 text-[13px] text-[var(--fin-ink-soft)]">
              <p>{error ? 'No pudimos cargar tus llaves.' : 'Cargando…'}</p>
              {error ? <button type="button" onClick={() => { setError(null); cargar(); }} className="mt-2 font-semibold text-[var(--fin-accent)]">Reintentar</button> : null}
            </div>
          ) : nueva ? (
            <div className="mt-3 flex flex-col gap-3">
              <p className="text-[13px] text-[var(--fin-ink-soft)]">Cópiala ahora. Al instalar el atajo te la pedirá.</p>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-[var(--fin-r-control)] bg-[var(--fin-bg)] px-3 py-3 text-[12px] text-[var(--fin-ink)]">{nueva.llave}</code>
                <BotonCopiar valor={nueva.llave} etiqueta="la llave" />
              </div>
              <p className="flex items-center gap-1.5 text-[12px] text-[var(--fin-ink-faint)]"><ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Solo se muestra esta vez. Guárdala en tu atajo.</p>
              <button type="button" onClick={() => setNueva(null)} className="self-start text-[13px] font-semibold text-[var(--fin-accent)]">Ya la pegué en Atajos</button>
            </div>
          ) : vivas.length ? (
            <div className="mt-3 flex items-start gap-2 text-[13px] text-[var(--fin-ink-soft)]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-accent)]" aria-hidden="true" />
              <p>Ya tienes {vivas.length === 1 ? 'una llave creada' : `${vivas.length} llaves creadas`}. Reutiliza la que guardaste en Atajos.</p>
            </div>
          ) : (
            <>
              <p className="mt-2 text-[13px] text-[var(--fin-ink-soft)]">Permite que Atajos registre movimientos en tu cuenta.</p>
              <button type="button" onClick={() => void crear()} disabled={creando} className="mt-3 inline-flex items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-4 py-3 text-[14px] font-semibold text-[var(--fin-on-accent)] disabled:opacity-60">
                <Plus className="h-4 w-4" aria-hidden="true" />{creando ? 'Creando…' : 'Crear mi llave'}
              </button>
            </>
          )}
          {vivas.length > 0 ? (
            <details className="mt-3 text-[12px] text-[var(--fin-ink-faint)]">
              <summary className="cursor-pointer py-1 font-medium">Administrar llaves</summary>
              <ul className="mt-2 flex flex-col divide-y divide-[var(--fin-line)]">
                {vivas.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-2 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[var(--fin-ink)]">{l.etiqueta} · ···{l.pista}</span>
                      <span className="mt-1 block">{l.usada_en ? `Último uso: ${fechaCorta(l.usada_en)}` : `Creada: ${fechaCorta(l.creada_en)} · Sin uso`}</span>
                    </span>
                    <button type="button" onClick={() => void revocar(l.id)} className="inline-flex items-center gap-1.5 rounded-[var(--fin-r-control)] px-2 py-2 text-[12px] font-semibold text-[var(--fin-out)] hover:bg-[var(--fin-out-bg)]"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Revocar</button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 leading-relaxed">La llave completa no se puede volver a mostrar. Si la perdiste, crea otra y actualiza tu atajo.</p>
              <button type="button" onClick={() => void crear()} disabled={creando} className="mt-2 inline-flex items-center gap-1.5 py-2 font-semibold text-[var(--fin-accent)] disabled:opacity-60"><Plus className="h-3.5 w-3.5" aria-hidden="true" />{creando ? 'Creando…' : 'Crear otra llave'}</button>
            </details>
          ) : null}
        </div>
      </div>

      <div className="flex gap-3 rounded-[var(--fin-r-card)] border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 sm:gap-4 sm:p-5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fin-soft)] text-[14px] font-bold text-[var(--fin-accent)]">2</span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--fin-ink)]"><Smartphone className="h-4 w-4" aria-hidden="true" /> Añade tu atajo</h3>
          <div role="group" aria-label="Tipo de atajo" className="mt-3 grid grid-cols-2 gap-1 rounded-[var(--fin-r-control)] bg-[var(--fin-bg)] p-1 sm:grid-cols-4">
            {(Object.keys(GUIAS) as TipoAtajo[]).map((tipo) => (
              <button key={tipo} type="button" aria-pressed={tipoAtajo === tipo} onClick={() => setTipoAtajo(tipo)} className={`rounded-[var(--fin-r-control)] px-2 py-2.5 text-[12px] font-semibold transition-colors ${tipoAtajo === tipo ? 'bg-[var(--fin-card)] text-[var(--fin-ink)] shadow-sm' : 'text-[var(--fin-ink-faint)]'}`}>{GUIAS[tipo].titulo}</button>
            ))}
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--fin-ink-soft)]">{guia.resumen}</p>
          <a href={urlAtajo(guia.archivo)} download={`${guia.archivo}.shortcut`} className="mt-3 flex items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-4 py-3 text-[14px] font-semibold text-[var(--fin-on-accent)]">
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />Añadir «{guia.archivo}»
          </a>
          <p className="mt-2 text-[12px] text-[var(--fin-ink-faint)]">{guia.requisito}</p>
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--fin-ink-soft)]">Ábrelo desde el iPhone, toca <strong>Añadir atajo</strong> y pega tu llave cuando te la pida.</p>
        </div>
      </div>

      <div className="flex gap-3 rounded-[var(--fin-r-card)] border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 sm:gap-4 sm:p-5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fin-soft)] text-[14px] font-bold text-[var(--fin-accent)]">3</span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--fin-ink)]"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Actívalo</h3>
          <ol className="mt-2 flex list-decimal flex-col gap-2 pl-4 text-[13px] leading-relaxed text-[var(--fin-ink-soft)]">
            {guia.pasos.map((paso, i) => <li key={i}>{paso}</li>)}
          </ol>
          <p className="mt-3 rounded-[var(--fin-r-control)] bg-[var(--fin-bg)] px-3 py-2 text-[12px] leading-relaxed text-[var(--fin-ink-faint)]">Cada atajo te avisa con una notificación si anotó el movimiento, en qué categoría quedó o por qué no lo anotó.</p>
        </div>
      </div>

      <details className="group rounded-[var(--fin-r-card)] border border-[var(--fin-line)] px-4 py-1 text-[13px] text-[var(--fin-ink-faint)]">
        <summary className="flex cursor-pointer list-none items-center gap-2 py-3 font-medium"><Info className="h-4 w-4 shrink-0" aria-hidden="true" /> Ayuda y configuración avanzada<ChevronDown className="ml-auto h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
        <div className="flex flex-col gap-3 pb-3">
          <p className="leading-relaxed">Tu llave permite registrar movimientos en LukApp. No es la clave de tu banco ni de Nequi. Guárdala solo en tus atajos y revócala desde aquí si dejas de usarla. Nunca la incluyas en un enlace.</p>
          <p className="leading-relaxed">Si un atajo dice «Llave inválida o revocada», crea otra llave arriba y vuelve a añadir el atajo. Si no ves ninguna notificación, revisa que Atajos tenga permiso para enviar notificaciones.</p>
          <details className="rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-bg)] px-3 py-2 text-[13px] text-[var(--fin-ink-faint)]">
            <summary className="cursor-pointer font-semibold text-[var(--fin-ink-soft)]">Crear tu propio atajo</summary>
            <ol className="mt-2 flex flex-col gap-2 leading-relaxed">
              <li>En <strong>Obtener contenido de URL</strong>, usa método <strong>POST</strong> y esta dirección:</li>
            </ol>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-3 text-[13px] text-[var(--fin-ink)]">{urlEndpoint}</code>
              <BotonCopiar valor={urlEndpoint} etiqueta="la dirección" />
            </div>
            <ol start={2} className="mt-2 flex flex-col gap-2 leading-relaxed">
              <li>En Encabezados, añade <code>x-api-key</code> con tu llave, sin «Bearer».</li>
              <li>En el cuerpo JSON envía <code>monto</code> y <code>comercio</code>. Opcionales: <code>categoria</code> (por ejemplo «Comida» o el nombre de una tuya), <code>tipo</code> (gasto o ingreso) y <code>fecha</code>. Para que LukApp lea un SMS, envía <code>origen: bancolombia</code> y el texto en <code>mensaje</code>.</li>
              <li>Agrega <strong>Obtener valor de diccionario</strong> con la clave <code>mensaje</code> y <strong>Mostrar notificación</strong> para ver el resultado. Con <code>solo_prueba</code> (Booleano true) LukApp responde sin guardar nada.</li>
            </ol>
          </details>
        </div>
      </details>
    </section>
  );
};
