import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ClipboardPaste, Loader2 } from 'lucide-react';
import type { ResultadoCodigo } from '../data/useSesion';
import { useMovimientoReducido } from '../lib/useMovimientoReducido';
import { CodigoVerificacion, type FaseCodigo } from './CodigoVerificacion';

interface VerificarCorreoProps {
  correo: string;
  onVerificar: (codigo: string) => Promise<ResultadoCodigo>;
  onReenviar: () => Promise<string | null>;
  onContinuar: () => void;
  /** Para quien confirmó con el enlace del correo en vez del código. */
  onIrAEntrar: () => void;
  largo?: number;
}

/** Supabase no deja pedir otro correo antes de un minuto. */
export const ESPERA_REENVIO_S = 60;
/** Aunque el servidor conteste al instante, las cápsulas alcanzan a unirse. */
const COMPROBANDO_MINIMO_MS = 650;
/** Lo que dura el código tachado antes de vaciar las casillas. */
const PAUSA_ERROR_MS = 1100;

type Aviso = { tono: 'error' | 'neutro'; texto: React.ReactNode } | null;

const agrupar = (codigo: string) => `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
const reloj = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Acompaña el cambio de alto de su contenido. La tarjeta está centrada en la
 * pantalla: si el texto o los botones cambian de tamaño de golpe, todo brinca
 * en plena animación del chulo.
 */
const AltoSuave: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => {
  const reducido = useMovimientoReducido();
  const contenido = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState<number | 'auto'>('auto');

  useLayoutEffect(() => {
    const nodo = contenido.current;
    if (!nodo || typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver(() => setAlto(nodo.offsetHeight));
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  return (
    <motion.div
      className={className}
      initial={false}
      animate={{ height: alto }}
      transition={reducido ? { duration: 0 } : { type: 'spring', duration: 0.6, bounce: 0 }}
    >
      {/* flow-root: sin él, los márgenes de adentro no contarían en la medida. */}
      <div ref={contenido} className="flow-root">
        {children}
      </div>
    </motion.div>
  );
};

export const VerificarCorreo: React.FC<VerificarCorreoProps> = ({
  correo,
  onVerificar,
  onReenviar,
  onContinuar,
  onIrAEntrar,
  largo = 6,
}) => {
  const [codigo, setCodigo] = useState('');
  const [fase, setFase] = useState<FaseCodigo>('escribiendo');
  const [aviso, setAviso] = useState<Aviso>(null);
  const [espera, setEspera] = useState(ESPERA_REENVIO_S);
  const [reenviando, setReenviando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  useEffect(() => {
    if (espera <= 0 || fase === 'exito') return;
    const id = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [espera, fase]);

  const comprobar = useCallback(
    async (completo: string) => {
      setFase('comprobando');
      setAviso(null);
      const [resultado] = await Promise.all([
        onVerificar(completo),
        new Promise((r) => setTimeout(r, COMPROBANDO_MINIMO_MS)),
      ]);
      if (!vivo.current) return;
      if (resultado.ok) {
        setFase('exito');
        return;
      }
      setFase('error');
      setAviso({
        tono: 'error',
        texto:
          resultado.motivo === 'codigo' ? (
            <>
              <s className="opacity-80">{agrupar(completo)}</s> no coincide o ya venció
            </>
          ) : (
            resultado.mensaje
          ),
      });
      setTimeout(() => {
        if (!vivo.current) return;
        setCodigo('');
        setFase('escribiendo');
        entrada.current?.focus();
      }, PAUSA_ERROR_MS);
    },
    [onVerificar],
  );

  const cambiar = (siguiente: string) => {
    setCodigo(siguiente);
    if (siguiente.length === largo) void comprobar(siguiente);
  };

  const pegar = async () => {
    try {
      const texto = await navigator.clipboard.readText();
      const digitos = texto.replace(/\D/g, '').slice(0, largo);
      if (digitos) cambiar(digitos);
      else entrada.current?.focus();
    } catch {
      // Sin permiso para leer el portapapeles: el teclado del sistema también ofrece pegar.
      entrada.current?.focus();
    }
  };

  const reenviar = async () => {
    setReenviando(true);
    const fallo = await onReenviar();
    if (!vivo.current) return;
    setReenviando(false);
    setAviso(fallo ? { tono: 'error', texto: fallo } : { tono: 'neutro', texto: 'Te mandamos un código nuevo.' });
    if (!fallo) setEspera(ESPERA_REENVIO_S);
  };

  const exito = fase === 'exito';
  const puedePegar = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center text-center"
    >
      <AltoSuave className="w-full">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={exito ? 'listo' : 'codigo'}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.35, delay: exito ? 0.1 : 0, ease: 'easeOut' } }}
          exit={{ opacity: 0, y: -4, transition: { duration: 0.18 } }}
        >
          <h2 className="text-[20px] font-bold text-[var(--fin-ink)]">
            {exito ? '¡Correo verificado!' : 'Revisa tu correo'}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
            {exito ? (
              'Tu cuenta quedó lista. Ya puedes empezar.\u00a0🦦'
            ) : (
              <>
                Escribe el código de {largo} dígitos que te mandamos a{' '}
                <strong className="break-all text-[var(--fin-ink)]">{correo}</strong>.
              </>
            )}
          </p>
        </motion.div>
      </AnimatePresence>
      </AltoSuave>

      <div className="mt-6 w-full" onClick={() => entrada.current?.focus()}>
        <CodigoVerificacion
          valor={codigo}
          onCambiar={cambiar}
          fase={fase}
          largo={largo}
          inputRef={entrada}
        />
      </div>

      <p
        aria-live="polite"
        className={`relative mt-3 min-h-[20px] text-[13px] font-medium ${
          aviso?.tono === 'error' ? 'text-[var(--fin-out)]' : 'text-[var(--fin-ink-faint)]'
        }`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {fase === 'comprobando' ? (
            <motion.span key="comprobando" exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              Comprobando…
            </motion.span>
          ) : null}
        </AnimatePresence>
        {fase === 'comprobando' ? null : exito ? <span className="sr-only">Correo verificado</span> : aviso?.texto}
      </p>

      <AltoSuave className="w-full">
      <AnimatePresence mode="wait" initial={false}>
      {exito ? (
        <motion.button
          key="entrar"
          type="button"
          onClick={onContinuar}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-card)] bg-[var(--fin-accent)] px-6 py-4 text-[15px] font-bold text-[var(--fin-on-accent)] shadow-lg shadow-amber-500/20 transition-colors hover:bg-[var(--fin-accent-hover)]"
        >
          Entrar a LukApp
          <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
        </motion.button>
      ) : (
        <motion.div key="ayudas" exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="mt-4 flex w-full items-center justify-between text-[13px]">
            {puedePegar ? (
              <button
                type="button"
                onClick={pegar}
                disabled={fase !== 'escribiendo'}
                className="flex items-center gap-1.5 rounded-[var(--fin-r-control)] py-2 font-semibold text-[var(--fin-ink)] transition-opacity disabled:opacity-40"
              >
                <ClipboardPaste className="h-4 w-4" strokeWidth={2.25} />
                Pegar código
              </button>
            ) : (
              <span />
            )}
            {espera > 0 ? (
              <span className="py-2 tabular-nums text-[var(--fin-ink-faint)]">Reenviar en {reloj(espera)}</span>
            ) : (
              <button
                type="button"
                onClick={reenviar}
                disabled={reenviando}
                className="flex items-center gap-1.5 py-2 font-semibold text-[var(--fin-warn-ink)] disabled:opacity-60"
              >
                {reenviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Reenviar código
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onIrAEntrar}
            className="mt-4 text-[13px] font-semibold text-[var(--fin-ink-soft)] transition-colors hover:text-[var(--fin-ink)]"
          >
            ¿Abriste el enlace del correo?{' '}
            <span className="text-[var(--fin-warn-ink)] underline underline-offset-2">Entrar</span>
          </button>
        </motion.div>
      )}
      </AnimatePresence>
      </AltoSuave>
    </motion.div>
  );
};
