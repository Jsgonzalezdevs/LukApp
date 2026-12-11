import { IconoSimbolo } from './IconoSimbolo';
import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, CheckCircle2, Trash2, X, Sparkles } from 'lucide-react';
import { resumirInstrucciones } from '../lib/instruccionesDictado';
import type { ParsedTransaction } from '../lib/parseTransaction';
import type { Cajita } from '../data/modelos';
import type { ConfirmDraft } from './ConfirmSheet';
import { formatCop } from '../lib/formatCop';
import { useCatalogo } from '../catalogoContexto';
import { useHapticFeedback } from '../hooks/useHapticFeedback';
import { useAudioFeedback } from '../hooks/useAudioFeedback';
import { RippleButton } from './RippleButton';

interface MultiCapturaModalProps {
  parsedList: ParsedTransaction[];
  cajitas?: readonly Cajita[];
  cuentaPorDefecto?: string | null;
  onSaveAll: (drafts: ConfirmDraft[]) => void | Promise<void>;
  onCancel: () => void;
}

export const MultiCapturaModal: React.FC<MultiCapturaModalProps> = ({
  parsedList,
  cajitas = [],
  cuentaPorDefecto,
  onSaveAll,
  onCancel,
}) => {
  const catalogo = useCatalogo();
  const haptic = useHapticFeedback();
  const audio = useAudioFeedback();

  const [guardando, setGuardando] = useState(false);
  const guardandoRef = useRef(false);
  const [items, setItems] = useState<ParsedTransaction[]>(parsedList);

  const eliminarItem = (index: number) => {
    haptic.trigger('light');
    audio.play('click');
    const filtrados = items.filter((_, i) => i !== index);
    if (filtrados.length === 0) {
      onCancel();
    } else {
      setItems(filtrados);
    }
  };

  const guardarTodos = async () => {
    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    haptic.trigger('medium');
    audio.play('click');

    const drafts: ConfirmDraft[] = items.map((item) => {
      const amountCop = item.amount ? Math.round(item.amount) : 0;
      return {
        kind: item.kind,
        amountCop,
        category: item.category,
        description: item.description || item.raw,
        cuentaId: item.cuentaId ?? cuentaPorDefecto ?? null,
        occurredOn: item.dateOverride || undefined,
        rawTranscript: item.raw,
      };
    });

    try { await onSaveAll(drafts); } finally { guardandoRef.current = false; setGuardando(false); }
  };

  const totalGastos = items
    .filter((i) => i.kind === 'gasto' && i.amount)
    .reduce((acc, i) => acc + (i.amount || 0), 0);

  const totalIngresos = items
    .filter((i) => i.kind === 'ingreso' && i.amount)
    .reduce((acc, i) => acc + (i.amount || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        className="w-full max-w-lg overflow-hidden rounded-t-[var(--fin-r-sheet)] sm:rounded-[var(--fin-r-sheet)] border border-[var(--fin-line)] bg-[var(--fin-card)] p-5 sm:p-6 shadow-2xl"
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-[var(--fin-line)]/50 pb-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-[var(--fin-r-control)] bg-[var(--fin-warn-bg)] text-[var(--fin-warn-ink)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[var(--fin-ink)]">
                {items.length} movimientos detectados
              </h2>
              <p className="text-[13px] text-[var(--fin-ink-soft)]">
                Revísalos antes de guardar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-8 w-8 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[var(--fin-ink-soft)] hover:text-[var(--fin-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Lista de movimientos detectados */}
        <div className="mt-4 max-h-[50vh] overflow-y-auto pr-1 flex flex-col gap-3">
          <AnimatePresence>
            {items.map((item, idx) => {
              const catObj = catalogo.de(item.category);
              const esGasto = item.kind === 'gasto';
              const cuentaObj = cajitas.find((c) => c.id === item.cuentaId);
              const indicaciones = resumirInstrucciones(
                item.instrucciones,
                { kind: item.kind, category: item.category, cuentaId: item.cuentaId, description: item.description },
                (clave) => catalogo.de(clave).nombre,
                (id) => cajitas.find((c) => c.id === id)?.nombre ?? null,
                'lista',
              );
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  className="flex items-start gap-3 rounded-[var(--fin-r-card)] border border-[var(--fin-line)]/60 bg-[var(--fin-bg)] py-3.5 pl-3.5 pr-2"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-control)] text-[20px] shadow-sm"
                    style={{ backgroundColor: catObj.color || (esGasto ? 'var(--fin-out)' : 'var(--fin-in)') }}
                    aria-hidden="true"
                  >
                    <IconoSimbolo valor={catObj.emoji || (esGasto ? '💸' : '💰')} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-[15px] font-bold text-[var(--fin-ink)]">
                        {item.description || catObj.nombre}
                      </p>
                      <p
                        className="shrink-0 whitespace-nowrap text-[15px] font-bold tabular-nums"
                        style={{ color: esGasto ? 'var(--fin-out)' : 'var(--fin-in)' }}
                      >
                        {esGasto ? '-' : '+'}
                        {formatCop(item.amount || 0)}
                      </p>
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[13px]">
                      <p className="min-w-0 truncate text-[var(--fin-ink-soft)]">
                        <span className="font-semibold">{catObj.nombre}</span>
                        {cuentaObj ? <span> · {cuentaObj.nombre}</span> : null}
                      </p>
                      <span className="shrink-0 text-[12px] font-bold uppercase tracking-wide text-[var(--fin-ink-faint)]">
                        {esGasto ? 'Gasto' : 'Ingreso'}
                      </span>
                    </div>
                    {indicaciones.length > 0 ? (
                      <ul className="mt-2 flex flex-col gap-1" aria-label="Lo que me pediste">
                        {indicaciones.map((linea) => (
                          <li
                            key={linea.texto}
                            className={`flex items-start gap-1.5 text-[13px] leading-snug ${
                              linea.tipo === 'hecho' ? 'text-[var(--fin-ink-soft)]' : 'text-[var(--fin-warn-ink)]'
                            }`}
                          >
                            {linea.tipo === 'hecho' ? (
                              <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0 text-[var(--fin-in)]" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-[var(--fin-warn)]" aria-hidden="true" />
                            )}
                            <span>{linea.texto}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => eliminarItem(idx)}
                    title="Eliminar este movimiento"
                    aria-label={`Eliminar ${item.description || catObj.nombre}`}
                    className="-my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fin-r-control)] text-[var(--fin-ink-faint)] transition-colors hover:bg-[var(--fin-out-bg)] hover:text-[var(--fin-out)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Resumen total */}
        <div className="mt-4 flex items-center justify-between border-t border-[var(--fin-line)]/50 pt-3 px-1 text-[13px]">
          <span className="font-medium text-[var(--fin-ink-soft)]">Total a registrar:</span>
          <div className="flex items-center gap-3 font-bold tabular-nums">
            {totalGastos > 0 && (
              <span className="text-[var(--fin-out)]">-{formatCop(totalGastos)}</span>
            )}
            {totalIngresos > 0 && (
              <span className="text-[var(--fin-in)]">+{formatCop(totalIngresos)}</span>
            )}
          </div>
        </div>

        {/* Botones de acción */}
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-[var(--fin-r-card)] border border-[var(--fin-line)] py-3 text-[15px] font-semibold text-[var(--fin-ink)] transition-colors hover:bg-[var(--fin-soft)]"
          >
            Cancelar
          </button>
          <RippleButton
            type="button"
            onClick={guardarTodos}
            disabled={guardando}
            rippleColor="rgba(255,255,255,0.4)"
            className="flex-[2] flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--fin-r-card)] bg-[var(--fin-accent)] px-4 py-3 text-[15px] font-bold text-[var(--fin-on-accent)] shadow-lg shadow-amber-500/25 transition-all hover:bg-[var(--fin-accent-hover)]"
          >
            <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden="true" />
            <span>{guardando ? 'Guardando…' : items.length === 1 ? 'Guardar' : `Guardar los ${items.length}`}</span>
          </RippleButton>
        </div>
      </motion.div>
    </div>
  );
};
