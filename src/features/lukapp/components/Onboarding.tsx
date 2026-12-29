import { useGuardadoFinanciero, type ResultadoGuardado } from '../hooks/useGuardadoFinanciero';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { NOMBRE_MAXIMO, validarNombre, validarTelefono } from '../../../lib/datosPersonales';
import { TypingText } from './TypingText';

interface OnboardingProps {
  /** El que entregó Google, para que la persona solo tenga que confirmarlo. */
  nombreInicial?: string;
  onTerminar: (datos: { nombre: string; telefono: string }) => ResultadoGuardado;
}

const CLASE_CAMPO =
  'w-full rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-4 py-4 text-[17px] text-[var(--fin-ink)] placeholder:text-[var(--fin-ink-ghost)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fin-accent)]';

const SOBRE_CUENTAS = [
  { emoji: '💵', texto: 'Ya tienes una cuenta lista: Efectivo.' },
  { emoji: '👛', texto: 'Crea las demás cuando quieras, en Dinero → Agregar cuenta.' },
  { emoji: '🔒', texto: 'Una cuenta es solo un nombre que tú le pones. Nunca pedimos claves ni números de cuenta.' },
];

/**
 * La bienvenida: quién eres y cómo empezar, nada sobre tu plata.
 *
 * Antes preguntaba en qué banco estaba el dinero y cuánto había. Para alguien
 * que acaba de llegar eso da desconfianza, así que las cuentas solo se explican
 * y cada quien las crea cuando le sirvan.
 */
export const Onboarding: React.FC<OnboardingProps> = ({ nombreInicial = '', onTerminar }) => {
  const [paso, setPaso] = useState(0);
  const guardado = useGuardadoFinanciero();
  // null = no ha tocado el campo. El nombre de Google puede llegar después de
  // montar, y no debe borrar lo que la persona ya esté escribiendo.
  const [nombreEscrito, setNombreEscrito] = useState<string | null>(null);
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState<string | null>(null);

  const nombre = nombreEscrito ?? nombreInicial;
  const primerNombre = nombre.trim().split(/\s+/)[0] ?? '';

  const continuar = () => {
    const nombreValido = validarNombre(nombre);
    if (!nombreValido.ok) {
      setPaso(0);
      setError(nombreValido.error);
      return;
    }
    if (paso === 0) {
      setError(null);
      setPaso(1);
      return;
    }
    const telefonoValido = validarTelefono(telefono);
    if (!telefonoValido.ok) {
      setPaso(1);
      setError(telefonoValido.error);
      return;
    }
    setError(null);
    if (paso === 1) {
      setPaso(2);
      return;
    }
    void guardado.ejecutar(() => onTerminar({ nombre: nombreValido.valor, telefono: telefonoValido.valor }));
  };

  const accesibilidadError = {
    'aria-invalid': error !== null,
    'aria-describedby': error ? 'onboarding-error' : undefined,
  };

  const pasos = [
    {
      titulo: '¿Cómo te llamas?',
      ayuda: nombreInicial && nombreEscrito === null ? '¿Está bien así? Cámbialo si quieres.' : 'Tu nombre y apellido.',
      cuerpo: (
        <input
          autoFocus
          value={nombre}
          onChange={(e) => {
            setNombreEscrito(e.target.value);
            setError(null);
          }}
          maxLength={NOMBRE_MAXIMO}
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="next"
          placeholder="Ej: Ana Pérez"
          aria-label="Tu nombre"
          {...accesibilidadError}
          className={CLASE_CAMPO}
        />
      ),
      boton: 'Continuar',
    },
    {
      titulo: '¿Cuál es tu celular?',
      ayuda: 'Para ayudarte si algo pasa con tu cuenta. No lo compartimos ni lo ven los demás.',
      cuerpo: (
        <>
          <input
            autoFocus
            type="tel"
            inputMode="tel"
            value={telefono}
            onChange={(e) => {
              setTelefono(e.target.value);
              setError(null);
            }}
            maxLength={24}
            autoComplete="tel"
            enterKeyHint="next"
            placeholder="300 123 4567"
            aria-label="Tu celular"
            {...accesibilidadError}
            className={`${CLASE_CAMPO} tabular-nums`}
          />
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--fin-ink-faint)]">
            ¿Es de otro país? Empieza con + y el indicativo. Al continuar aceptas nuestra{' '}
            <a href="/legal#privacidad" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              política de datos
            </a>
            .
          </p>
        </>
      ),
      boton: 'Continuar',
    },
    {
      titulo: primerNombre ? `Listo, ${primerNombre}.` : 'Todo listo.',
      ayuda: 'Así funcionan las cuentas en LukApp:',
      cuerpo: (
        <ul className="flex flex-col gap-3 rounded-[var(--fin-r-card)] bg-[var(--fin-soft)] px-4 py-4">
          {SOBRE_CUENTAS.map(({ emoji, texto }) => (
            <li key={emoji} className="flex gap-3 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
              <span aria-hidden="true">{emoji}</span>
              <span>{texto}</span>
            </li>
          ))}
        </ul>
      ),
      boton: 'Entrar a LukApp',
    },
  ];

  const actual = pasos[paso]!;
  const ultimo = paso === pasos.length - 1;
  const mensajeError = error ?? guardado.error;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--fin-scrim)] p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenida"
    >
      <AnimatePresence mode="wait">
        <motion.form
          key={paso}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            continuar();
          }}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="fin-glass w-full max-w-sm rounded-[var(--fin-r-sheet)] bg-[var(--fin-card)] p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:pb-6"
        >
          <div className="flex gap-2" role="img" aria-label={`Paso ${paso + 1} de ${pasos.length}`}>
            {pasos.map((_, i) => (
              <span
                key={i}
                className="h-1 flex-1 rounded-[var(--fin-r-pill)] transition-colors"
                style={{ backgroundColor: i <= paso ? 'var(--fin-ink)' : 'var(--fin-line)' }}
              />
            ))}
          </div>

          <h2
            className="mt-6 text-[var(--fin-ink)]"
            style={{ font: 'var(--fin-t-titulo-xl)', letterSpacing: 'var(--fin-track-titulo-xl)' }}
          >
            <TypingText text={actual.titulo} />
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">{actual.ayuda}</p>

          <div className="mt-5">{actual.cuerpo}</div>
          {mensajeError ? (
            <p id="onboarding-error" role="alert" className="mt-3 text-sm text-[var(--fin-out)]">
              {mensajeError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={guardado.ocupado}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-5 py-4 text-[17px] font-semibold text-[var(--fin-on-accent)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {ultimo ? <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" /> : null}
            {guardado.ocupado ? 'Guardando…' : actual.boton}
            {!ultimo ? <ArrowRight className="h-4 w-4 opacity-60" strokeWidth={2.5} aria-hidden="true" /> : null}
          </button>

          {paso > 0 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPaso(paso - 1);
              }}
              disabled={guardado.ocupado}
              className="mt-1 w-full rounded-[var(--fin-r-control)] py-3 text-[15px] text-[var(--fin-ink-faint)] transition-colors hover:text-[var(--fin-ink)]"
            >
              Volver
            </button>
          ) : null}
        </motion.form>
      </AnimatePresence>
    </motion.div>
  );
};
