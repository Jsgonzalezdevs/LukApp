import React, { useCallback, useEffect, useState } from 'react';
import { Check, MessageCircle, ShieldCheck } from 'lucide-react';
import { apiUrl } from '../../../lib/api';
import { obtenerSupabase } from '../data/supabase';
import { enlaceChatWhatsapp, enlaceConectarWhatsapp, numeroBotWhatsapp } from '../lib/botWhatsapp';

interface VinculoWhatsapp {
  conectado_en: string;
  usado_en: string | null;
}

const EJEMPLOS = [
  'almuerzo 18 mil',
  'ayer 30 lucas de taxi con Nequi',
  'mercado 120 mil y farmacia 25 mil',
  'me pagaron 2 millones de nómina',
];

const fechaCorta = (iso: string): string =>
  new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

const llamar = async <T,>(ruta: string, metodo: 'GET' | 'POST'): Promise<T> => {
  const cliente = obtenerSupabase();
  const sesion = cliente ? (await cliente.auth.getSession()).data.session : null;
  if (!sesion?.access_token) throw new Error('Inicia sesión para conectar tu WhatsApp.');
  const respuesta = await fetch(apiUrl(ruta), {
    method: metodo,
    headers: { Authorization: `Bearer ${sesion.access_token}` },
  });
  const datos = (await respuesta.json().catch(() => ({}))) as T & { error?: string };
  if (!respuesta.ok) throw new Error(datos.error ?? 'No se pudo hablar con LukApp. Intenta de nuevo.');
  return datos;
};

const mensajeDe = (error: unknown): string =>
  error instanceof Error && error.name !== 'TypeError' ? error.message : 'Revisa tu conexión e inténtalo de nuevo.';

/**
 * Conectar el bot de WhatsApp. La app pide un código, y es la persona quien lo
 * manda desde su propio WhatsApp: así queda probado que ese chat es suyo sin
 * tener que escribir ni guardar su número.
 */
export const PanelWhatsapp: React.FC = () => {
  const numero = numeroBotWhatsapp();
  /** `undefined` mientras carga; `null` si no hay ninguno conectado. */
  const [vinculo, setVinculo] = useState<VinculoWhatsapp | null | undefined>(undefined);
  const [codigo, setCodigo] = useState<{ codigo: string; minutos: number } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const datos = await llamar<{ vinculo: VinculoWhatsapp | null }>('/api/whatsapp/vinculo', 'GET');
      setVinculo(datos.vinculo);
      if (datos.vinculo) setCodigo(null);
      setError(null);
    } catch (e) {
      setError(mensajeDe(e));
    }
  }, []);

  useEffect(() => {
    if (!numero) return;
    void cargar();
    // La conexión se termina en WhatsApp: al volver, la pantalla ya lo sabe.
    const alVolver = () => { if (document.visibilityState === 'visible') void cargar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [cargar, numero]);

  const hacer = async (accion: () => Promise<void>) => {
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setOcupado(false);
    }
  };

  const pedirCodigo = () => hacer(async () => {
    setCodigo(await llamar<{ codigo: string; minutos: number }>('/api/whatsapp/codigo', 'POST'));
  });
  const desconectar = () => hacer(async () => {
    await llamar('/api/whatsapp/desconectar', 'POST');
    setVinculo(null);
  });

  const principal = 'mt-4 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-4 py-3 text-[14px] font-semibold text-[var(--fin-on-accent)] disabled:opacity-60';
  const secundario = 'mt-3 self-start py-2 text-[13px] font-semibold disabled:opacity-60';

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="px-1">
        <h2 className="text-[20px] font-semibold tracking-tight text-[var(--fin-ink)]">Anota por WhatsApp</h2>
        <p className="mt-1 text-[14px] text-[var(--fin-ink-soft)]">Escríbele a Luki, o mándale una nota de voz, y el gasto queda en LukApp.</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-[var(--fin-r-card)] bg-[var(--fin-out-bg)] px-4 py-3 text-[13px] text-[var(--fin-out-ink)]">{error}</p>
      ) : null}

      <div className="flex flex-col rounded-[var(--fin-r-card)] border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 sm:p-5">
        {!numero ? (
          <p className="text-[14px] text-[var(--fin-ink-soft)]">El bot de WhatsApp todavía no está activo.</p>
        ) : vinculo === undefined ? (
          error
            ? <button type="button" onClick={() => void cargar()} className="self-start text-[13px] font-semibold text-[var(--fin-accent)]">Reintentar</button>
            : <p className="text-[13px] text-[var(--fin-ink-soft)]">Cargando…</p>
        ) : vinculo ? (
          <>
            <p className="flex items-center gap-2 text-[16px] font-semibold text-[var(--fin-ink)]"><Check className="h-4 w-4 text-[var(--fin-accent)]" aria-hidden="true" />Tu WhatsApp está conectado</p>
            <p className="mt-1 text-[13px] text-[var(--fin-ink-soft)]">
              {vinculo.usado_en ? `Último movimiento anotado: ${fechaCorta(vinculo.usado_en)}` : `Conectado el ${fechaCorta(vinculo.conectado_en)}. Todavía no has anotado nada.`}
            </p>
            <a href={enlaceChatWhatsapp(numero)} target="_blank" rel="noreferrer" className={principal}><MessageCircle className="h-4 w-4" aria-hidden="true" />Abrir el chat</a>
            <button type="button" onClick={() => void desconectar()} disabled={ocupado} className={`${secundario} text-[var(--fin-out)]`}>Desconectar</button>
          </>
        ) : codigo ? (
          <>
            <p className="text-[14px] text-[var(--fin-ink-soft)]">Se abre WhatsApp con este mensaje ya escrito. Solo envíalo:</p>
            <p className="mt-3 select-all rounded-[var(--fin-r-control)] bg-[var(--fin-bg)] px-3 py-3 text-center text-[16px] font-semibold text-[var(--fin-ink)]">Conectar LukApp {codigo.codigo}</p>
            <a href={enlaceConectarWhatsapp(numero, codigo.codigo)} target="_blank" rel="noreferrer" className={principal}><MessageCircle className="h-4 w-4" aria-hidden="true" />Abrir WhatsApp</a>
            <p className="mt-2 text-[12px] text-[var(--fin-ink-faint)]">El código sirve una vez y vence en {codigo.minutos} minutos. No se lo pases a nadie: quien lo envíe anotará en tu cuenta.</p>
            <button type="button" onClick={() => void cargar()} className={`${secundario} text-[var(--fin-accent)]`}>Ya lo envié</button>
          </>
        ) : (
          <>
            <p className="text-[14px] text-[var(--fin-ink-soft)]">Conecta tu WhatsApp una sola vez. No tienes que escribir tu número.</p>
            <button type="button" onClick={() => void pedirCodigo()} disabled={ocupado} className={principal}><MessageCircle className="h-4 w-4" aria-hidden="true" />{ocupado ? 'Preparando…' : 'Conectar mi WhatsApp'}</button>
          </>
        )}
      </div>

      <div className="rounded-[var(--fin-r-card)] border border-[var(--fin-line)] bg-[var(--fin-card)] p-4 sm:p-5">
        <h3 className="text-[16px] font-semibold text-[var(--fin-ink)]">Qué le puedes escribir</h3>
        <ul className="mt-3 flex flex-col gap-2">
          {EJEMPLOS.map((ejemplo) => (
            <li key={ejemplo} className="self-start rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-3 py-2 text-[14px] text-[var(--fin-ink)]">{ejemplo}</li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--fin-ink-soft)]">Te responde qué anotó y en qué categoría. Si algo quedó mal, toca <strong>Deshacer</strong>. Las notas de voz usan tu cupo mensual de registros por voz.</p>
      </div>

      <p className="flex gap-2 px-1 text-[12px] leading-relaxed text-[var(--fin-ink-faint)]"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />LukApp no guarda tu número ni tus notas de voz. Los mensajes pasan por WhatsApp (Meta). Nunca escribas claves ni números de tarjeta.</p>
    </section>
  );
};
