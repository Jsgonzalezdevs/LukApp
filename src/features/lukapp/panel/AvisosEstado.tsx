/**
 * Los avisos de arriba: sin conexión, sin almacenamiento, cambios sin subir y
 * errores del libro.
 */
import React, { useState } from 'react';
import { AlertTriangle, CloudOff, X } from 'lucide-react';
import { COPY } from '../copy';
import type { Almacen } from '../data/useAlmacen';

export const AvisosEstado: React.FC<{ enLinea: boolean; almacen: Almacen }> = ({ enLinea, almacen }) => {
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const atascado = almacen.cambioAtascado;
  const detras = almacen.cambiosPendientes - 1;

  const descartar = async () => {
    setDescartando(true);
    try {
      await almacen.descartarCambioAtascado();
    } finally {
      setDescartando(false);
      setConfirmandoDescarte(false);
    }
  };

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
      {/* El servidor rechaza el primer cambio una y otra vez: reintentar solo no
          lo va a arreglar, y mientras siga ahí nada de lo que viene detrás
          sube. Se dice qué cambio es y por qué falla, y la persona decide. */}
      {atascado ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] px-4 py-3" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-warn)]" strokeWidth={2.5} />
          <div className="flex-1 text-[13px] leading-relaxed text-[var(--fin-warn-ink)]">
            <p className="font-semibold">No pudimos subir un cambio</p>
            <p>
              {atascado.descripcion}. El servidor lo rechazó {atascado.intentos} veces: «{atascado.error}»
            </p>
            <p className="mt-1">
              {detras > 0
                ? `Mientras siga pendiente, ${detras === 1 ? 'el otro cambio que hiciste después tampoco sube' : `los ${detras} cambios que hiciste después tampoco suben`}. `
                : ''}
              Si tu sesión venció, vuelve a entrar y se sube solo. Si no, puedes descartarlo.
            </p>
            {confirmandoDescarte ? (
              <>
                <p className="mt-2 font-semibold">Se borrará de este aparato y verás lo que tiene guardado el servidor. No se puede deshacer.</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void descartar()}
                    disabled={descartando}
                    className="rounded-[var(--fin-r-pill)] bg-[var(--fin-out-bg)] px-3 py-1.5 font-bold text-[var(--fin-out-ink)] disabled:opacity-50"
                  >
                    Sí, descartarlo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmandoDescarte(false)}
                    disabled={descartando}
                    className="rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] px-3 py-1.5 font-bold text-[var(--fin-ink)]"
                  >
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmandoDescarte(true)}
                className="mt-2 rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] px-3 py-1.5 font-bold text-[var(--fin-ink)]"
              >
                Descartar este cambio
              </button>
            )}
          </div>
        </div>
      ) : almacen.cambiosPendientes > 0 ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] px-4 py-3">
          <CloudOff
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fin-warn)]"
            strokeWidth={2.5}
          />
          <p className="text-[13px] leading-relaxed text-[var(--fin-warn-ink)]">
            {almacen.cambiosPendientes === 1 ? 'Tienes 1 cambio sin subir. ' : `Tienes ${almacen.cambiosPendientes} cambios sin subir. `}
            {enLinea
              ? almacen.cambiosPendientes === 1 ? 'Estamos intentando subirlo de nuevo.' : 'Estamos intentando subirlos de nuevo.'
              : almacen.cambiosPendientes === 1 ? 'Se sube solo en cuanto vuelva la conexión.' : 'Se suben solos en cuanto vuelva la conexión.'}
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
