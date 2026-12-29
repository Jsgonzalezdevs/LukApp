import { useGuardadoFinanciero, type ResultadoGuardado } from '../hooks/useGuardadoFinanciero';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Landmark } from 'lucide-react';
import { formatAmountInput } from '../lib/formatCop';
import type { ClaseCuenta } from '../data/modelos';
import { TecladoNumerico } from './TecladoNumerico';
import { TypingText } from './TypingText';
import { IconoCuenta } from './IconoCuenta';
import { entidadDeCuenta, estiloEntidad } from '../lib/entidadesFinancieras';

interface OnboardingProps {
  onTerminar: (datos: {
    nombre: string;
    banco: string | null;
    claseCuenta: ClaseCuenta | null;
    saldoCop: number | null;
  }) => ResultadoGuardado;
}

interface FuenteDinero {
  nombre: string;
  claseCuenta: ClaseCuenta;
}

/** Este paso solo agrega entidades externas; Efectivo ya viene creado. */
const FUENTES: readonly FuenteDinero[] = [
  { nombre: 'Bancolombia', claseCuenta: 'banco' },
  { nombre: 'Nu', claseCuenta: 'banco' },
  { nombre: 'Nequi', claseCuenta: 'billetera' },
  { nombre: 'Daviplata', claseCuenta: 'billetera' },
  { nombre: 'Davivienda', claseCuenta: 'banco' },
  { nombre: 'Lulo Bank', claseCuenta: 'banco' },
  { nombre: 'BBVA', claseCuenta: 'banco' },
  { nombre: 'Falabella', claseCuenta: 'banco' },
  { nombre: 'Otro', claseCuenta: 'banco' },
];

const ETIQUETA_CLASE: Record<ClaseCuenta, string> = {
  efectivo: 'Efectivo',
  banco: 'Cuenta bancaria',
  billetera: 'Billetera digital',
};

const esNombreEfectivo = (valor: string): boolean =>
  /\befectivo\b/.test(
    valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase(),
  );

/** El logo sobre el color del banco: hay quien reconoce su banco por la pinta y no por el nombre. */
const LogoFuente = ({ fuente }: { fuente: FuenteDinero }) => {
  const cuenta = { ...fuente, tipo: 'cuenta' as const, icon: 'wallet' };
  const entidad = entidadDeCuenta(cuenta);
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
      style={entidad ? estiloEntidad(entidad) : undefined}
      aria-hidden="true"
    >
      {entidad ? <IconoCuenta cuenta={cuenta} tamano={20} /> : <Landmark className="h-5 w-5" strokeWidth={2} />}
    </span>
  );
};

/**
 * La bienvenida: cuatro pantallas, UNA pregunta en cada una.
 */
export const Onboarding: React.FC<OnboardingProps> = ({
  onTerminar,
}) => {
  const [paso, setPaso] = useState(0);
  const guardado = useGuardadoFinanciero();
  const [nombre, setNombre] = useState('');
  const [fuente, setFuente] = useState<FuenteDinero | null>(null);
  const [otroBanco, setOtroBanco] = useState('');
  const [digitos, setDigitos] = useState('');

  const otroEsEfectivo = fuente?.nombre === 'Otro' && esNombreEfectivo(otroBanco);
  const bancoFinal = fuente?.nombre === 'Otro' && !otroEsEfectivo
    ? otroBanco.trim() || null
    : (fuente?.nombre === 'Otro' ? null : (fuente?.nombre ?? null));
  const claseCuentaFinal = bancoFinal ? (fuente?.claseCuenta ?? 'banco') : null;
  const saldoCop = digitos === '' ? null : Number(digitos);

  const siguiente = () => setPaso((p) => Math.min(p + 1, pasos.length - 1));
  const cerrar = () =>
    guardado.ejecutar(() => onTerminar({
      nombre: nombre.trim(),
      banco: bancoFinal,
      claseCuenta: claseCuentaFinal,
      saldoCop: bancoFinal ? saldoCop : null,
    }));

  const pasos = [
    {
      titulo: '¿Cómo te llamas?',
      ayuda: 'Solo para saludarte.',
      cuerpo: (
        <input
          autoFocus
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && siguiente()}
          placeholder="Tu nombre"
          aria-label="Tu nombre"
          className="w-full rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-4 py-4 text-[17px] text-[var(--fin-ink)] placeholder:text-[var(--fin-ink-ghost)] focus:outline-none"
        />
      ),
      boton: 'Continuar',
      salida: 'Prefiero no decirlo',
    },
    {
      titulo: '¿Dónde tienes tu plata?',
      ayuda: 'Toca una. Después agregas más.',
      cuerpo: (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {FUENTES.map((opcion) => (
              <button
                key={opcion.nombre}
                type="button"
                onClick={() => setFuente(opcion)}
                aria-pressed={fuente?.nombre === opcion.nombre}
                className={`flex items-center gap-2 rounded-[var(--fin-r-pill)] py-2 pl-2 pr-4 text-[15px] font-semibold transition-colors ${
                  fuente?.nombre === opcion.nombre
                    ? 'bg-[var(--fin-accent)] text-[var(--fin-on-accent)]'
                    : 'bg-[var(--fin-soft)] text-[var(--fin-ink-soft)]'
                }`}
              >
                <LogoFuente fuente={opcion} />
                {opcion.nombre}
              </button>
            ))}
          </div>
          {fuente?.nombre === 'Otro' ? (
            <input
              autoFocus
              value={otroBanco}
              onChange={(e) => setOtroBanco(e.target.value)}
              placeholder="Ej: Banco de Bogotá"
              aria-label="Nombre del banco"
              aria-invalid={otroEsEfectivo}
              aria-describedby={otroEsEfectivo ? 'onboarding-otro-error' : undefined}
              className="w-full rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-4 py-3 text-[17px] text-[var(--fin-ink)] placeholder:text-[var(--fin-ink-ghost)] focus:outline-none"
            />
          ) : null}
          {otroEsEfectivo ? (
            <p id="onboarding-otro-error" role="alert" className="text-[13px] leading-relaxed text-[var(--fin-out)]">
              Efectivo ya viene incluido. Aquí elige un banco o una billetera.
            </p>
          ) : null}
        </div>
      ),
      boton: 'Continuar',
      salida: 'Ninguna por ahora',
    },
    {
      titulo: bancoFinal ? `¿Cuánto tienes en ${bancoFinal}?` : '¿Cuánto tienes?',
      ayuda: bancoFinal
        ? 'Si no sabes, toca «Empezar en $0».'
        : 'No elegiste un banco. Podrás confirmar el saldo de Efectivo desde el inicio.',
      cuerpo: (
        <div className="flex flex-col gap-4">
          <p
            className="tabular-nums"
            style={{
              font: 'var(--fin-t-cifra)',
              letterSpacing: 'var(--fin-track-cifra)',
              color: digitos === '' ? 'var(--fin-ink-ghost)' : 'var(--fin-ink)',
            }}
          >
            {digitos === '' ? '$0' : `$${formatAmountInput(saldoCop)}`}
          </p>
          <TecladoNumerico
            onDigito={(d) => setDigitos((prev) => (prev + d).replace(/^0+(?=\d)/, '').slice(0, 12))}
            onBorrar={() => setDigitos((prev) => prev.slice(0, -1))}
          />
        </div>
      ),
      boton: 'Continuar',
      salida: 'Empezar en $0',
    },
    {
      titulo: nombre.trim() ? `Listo, ${nombre.trim()}.` : 'Todo listo.',
      ayuda: 'Ya puedes empezar.',
      cuerpo: (
        <div className="rounded-[var(--fin-r-card)] bg-[var(--fin-soft)] px-4 py-4">
          {bancoFinal && claseCuentaFinal ? (
            <>
              <p className="text-[13px] text-[var(--fin-ink-faint)]">Crearás 1 cuenta</p>
              <p className="mt-1 text-[17px] font-semibold text-[var(--fin-ink)]">
                {bancoFinal} · {ETIQUETA_CLASE[claseCuentaFinal]}
              </p>
              <p className="mt-1 tabular-nums text-[15px] text-[var(--fin-ink-soft)]">
                {saldoCop === null ? 'Saldo inicial: $0 (lo ajustas cuando quieras)' : `Saldo inicial: $${formatAmountInput(saldoCop)}`}
              </p>
              <button
                type="button"
                onClick={() => setPaso(2)}
                className="mt-3 text-[15px] font-semibold text-[var(--fin-accent)]"
              >
                Editar saldo inicial
              </button>
            </>
          ) : (
            <>
              <p className="text-[17px] font-semibold text-[var(--fin-ink)]">No crearás cuentas todavía</p>
              <p className="mt-1 text-[15px] text-[var(--fin-ink-soft)]">
                Empiezas con Efectivo. Tu banco lo agregas después, en Dinero.
              </p>
            </>
          )}
        </div>
      ),
      boton: 'Entrar a LukApp',
      salida: 'Volver',
    },
  ];

  const indice = Math.min(Math.max(paso, 0), pasos.length - 1);
  const actual = pasos[indice];
  const ultimo = indice === pasos.length - 1;
  const continuarDeshabilitado = indice === 1
    && fuente?.nombre === 'Otro'
    && (otroBanco.trim() === '' || otroEsEfectivo);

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
        <motion.div
          key={indice}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="fin-glass w-full max-w-sm rounded-[var(--fin-r-sheet)] bg-[var(--fin-card)] p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:pb-6"
        >
          <div className="flex gap-2" aria-label={`Paso ${indice + 1} de ${pasos.length}`}>
            {pasos.map((_, i) => (
              <span
                key={i}
                className="h-1 flex-1 rounded-[var(--fin-r-pill)] transition-colors"
                style={{
                  backgroundColor: i <= indice ? 'var(--fin-ink)' : 'var(--fin-line)',
                }}
              />
            ))}
          </div>

          <h2
            className="mt-6 text-[var(--fin-ink)]"
            style={{ font: 'var(--fin-t-titulo-xl)', letterSpacing: 'var(--fin-track-titulo-xl)' }}
          >
            <TypingText text={actual.titulo} />
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
            {actual.ayuda}
          </p>

          <div className="mt-5">{actual.cuerpo}</div>
          {guardado.error ? <p role="alert" className="mt-3 text-sm text-[var(--fin-out)]">{guardado.error}</p> : null}

          <button
            type="button"
            onClick={() => {
              if (!ultimo) {
                if (indice === 1 && !bancoFinal) { setPaso(3); return; }
                siguiente();
                return;
              }
              cerrar();
            }}
            disabled={guardado.ocupado || continuarDeshabilitado}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-5 py-4 text-[17px] font-semibold text-[var(--fin-on-accent)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            {guardado.ocupado ? 'Guardando…' : actual.boton}
            {!ultimo ? (
              <ArrowRight className="h-4 w-4 opacity-60" strokeWidth={2.5} aria-hidden="true" />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => {
              if (ultimo) {
                setPaso((p) => Math.max(0, p - 1));
              } else {
                if (indice === 1) { setFuente(null); setOtroBanco(''); setDigitos(''); setPaso(3); return; }
                if (indice === 2) setDigitos('');
                siguiente();
              }
            }}
            disabled={guardado.ocupado}
            className="mt-1 w-full rounded-[var(--fin-r-control)] py-3 text-[15px] text-[var(--fin-ink-faint)] transition-colors hover:text-[var(--fin-ink)]"
          >
            {actual.salida}
          </button>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
};
