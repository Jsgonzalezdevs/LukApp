import React from 'react';
import { ArrowRight, ChevronRight, Sparkles } from 'lucide-react';

interface TarjetaPremiumProps {
  /** Mientras el plan no se conoce se trata como Normal: ofrecer Premium nunca le quita nada a nadie. */
  esPremium: boolean;
  onAbrir: () => void;
}

/**
 * La puerta de entrada a Premium arriba de Ajustes. Antes la única forma de
 * llegar era la última fila de «La app» y, ya en Cuenta, bajar más allá del ID:
 * casi nadie la encontraba. Lleva los colores de la invitación (morado hondo,
 * fijo en los dos temas) para que se reconozca como la misma cosa.
 */
export const TarjetaPremium: React.FC<TarjetaPremiumProps> = ({ esPremium, onAbrir }) => {
  if (esPremium) {
    return (
      <button
        type="button"
        onClick={onAbrir}
        className="flex w-full items-center gap-3 rounded-[var(--fin-r-card)] border border-[#8f32ff]/30 bg-[var(--fin-card)] px-4 py-3.5 text-left transition-colors hover:bg-[var(--fin-soft)]"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[#261044] text-lime-200" aria-hidden="true">
          <Sparkles className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold text-[var(--fin-ink)]">Tienes Premium 💜</span>
          <span className="mt-0.5 block text-[15px] text-[var(--fin-ink-soft)]">Mira todo lo que incluye tu plan</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--fin-ink-ghost)]" strokeWidth={2.5} aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onAbrir}
      className="relative w-full overflow-hidden rounded-[var(--fin-r-card)] border border-white/15 bg-[#261044] p-5 text-left text-white shadow-[0_18px_40px_-24px_rgba(38,16,68,0.9)] transition-transform active:scale-[0.99]"
    >
      <span className="pointer-events-none absolute inset-0" aria-hidden="true">
        <span className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-fuchsia-400/35 blur-3xl" />
        <span className="absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-lime-300/20 blur-3xl" />
      </span>
      <span className="relative flex flex-col gap-3">
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[12px] font-bold tracking-[0.08em] text-white/85 uppercase">
          <Sparkles className="h-3.5 w-3.5 text-lime-200" strokeWidth={2.35} aria-hidden="true" />
          Premium
        </span>
        <span className="block">
          <span className="block text-balance text-[22px] font-semibold leading-tight tracking-[-0.03em]">
            Saca más de LukApp con Premium
          </span>
          <span className="mt-1.5 block text-[15px] leading-snug text-white/75">
            Más cupo para dictar por voz, el Asesor IA y los extractos PDF, y extras que el plan Normal no tiene.
          </span>
        </span>
        <span className="inline-flex min-h-11 w-fit items-center gap-2 rounded-[var(--fin-r-control)] bg-[#8f32ff] px-4 text-[15px] font-semibold text-white shadow-lg shadow-purple-950/40">
          Ver beneficios y precios
          <ArrowRight className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
        </span>
      </span>
    </button>
  );
};
