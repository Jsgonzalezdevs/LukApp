/**
 * Los avisos de arriba: sin conexión, sin almacenamiento, cambios sin subir y
 * errores del libro.
 */
import React from 'react';
import { AlertTriangle, CloudOff, X } from 'lucide-react';
import { COPY } from '../copy';
import type { Almacen } from '../data/useAlmacen';

export const AvisosEstado: React.FC<{ enLinea: boolean; almacen: Almacen }> = ({ enLinea, almacen }) => {
  return (
    <>
      {!enLinea ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] px-4 py-3" role="status">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-warn)]" strokeWidth={2.5} />
          <p className="text-[13px] leading-relaxed text-[var(--fin-warn-ink)]">Estás sin conexión. Puedes seguir viendo lo que ya tienes; los cambios se guardan y se sincronizan al volver la señal.</p>
        </div>
      ) : null}
      {/* Storage that cannot remember has to say so — silently losing a month of
      entries is far worse than an ugly banner. */}
      {!almacen.persistente ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] px-4 py-3">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-warn)]"
            strokeWidth={2.5}
          />
          <p className="text-[13px] leading-relaxed text-[var(--fin-warn-ink)]">
            {COPY.almacen.sinPersistencia}
          </p>
        </div>
      ) : null}

      {/* Anotaste algo sin señal: se ve de una en el aparato, pero le falta
          subir. El aviso desaparece solo en cuanto vuelve la conexión y la
          cola se vacía — no hace falta que la persona haga nada. */}
      {almacen.cambiosPendientes > 0 ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] px-4 py-3">
          <CloudOff
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-warn)]"
            strokeWidth={2.5}
          />
          <p className="text-[13px] leading-relaxed text-[var(--fin-warn-ink)]">
            {almacen.cambiosPendientes === 1
              ? 'Tienes 1 cambio sin subir. Se sube solo en cuanto vuelva la conexión.'
              : `Tienes ${almacen.cambiosPendientes} cambios sin subir. Se suben solos en cuanto vuelva la conexión.`}
          </p>
        </div>
      ) : null}

      {almacen.error ? (
        <div
          className="mb-4 flex items-start gap-2.5 rounded-[var(--fin-r-card)] bg-[var(--fin-out-bg)] px-4 py-3"
          role="alert"
          aria-live="assertive"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-out)]"
            strokeWidth={2.5}
          />
          <p className="flex-1 text-[13px] leading-relaxed text-[var(--fin-out-ink)]">
            {almacen.error}
          </p>
          <button
            type="button"
            onClick={almacen.descartarError}
            aria-label={COPY.almacen.descartar}
            className="shrink-0 rounded-[var(--fin-r-control)] p-1 text-[var(--fin-out-ink)]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.5} />
          </button>
        </div>
      ) : null}
    </>
  );
};
