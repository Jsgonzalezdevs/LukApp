import React, { useEffect, useRef, useState } from 'react';
import { MOTIVOS_REPORTE, type MotivoReporte } from '../../../lib/reporteAsesor';

/**
 * Sale al tocar 👎. Nada se envía hasta elegir un motivo, y antes se dice qué
 * va en el reporte: la pregunta y la respuesta pueden tener cifras de la persona.
 */
export const ReporteRespuesta: React.FC<{
  onEnviar: (motivo: MotivoReporte) => Promise<boolean>;
  /** Al reabrir el chat: ya se había reportado, no se vuelve a preguntar. */
  motivoGuardado?: boolean;
  /** Solo si la persona acaba de tocar 👎; al reabrir un chat no debe saltar la pantalla. */
  bajar?: boolean;
}> = ({ onEnviar, motivoGuardado = false, bajar = true }) => {
  const [estado, setEstado] = useState<'eligiendo' | 'enviando' | 'enviado' | 'fallo'>(motivoGuardado ? 'enviado' : 'eligiendo');
  // Sale debajo de los botones, que suelen estar justo encima del campo de texto: sin bajar, parece que el 👎 no hizo nada.
  const caja = useRef<HTMLElement>(null);
  useEffect(() => { if (bajar) caja.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [estado, bajar]);

  if (estado === 'enviado') {
    return <p role="status" className="mt-2 text-[13px] text-[var(--fin-ink-soft)]">Gracias, lo recibimos y lo vamos a revisar. 🦦</p>;
  }

  const enviar = async (motivo: MotivoReporte) => {
    setEstado('enviando');
    setEstado((await onEnviar(motivo)) ? 'enviado' : 'fallo');
  };

  return (
    <section ref={caja} aria-label="Reportar esta respuesta" className="mt-2">
      <p className="text-[13px] font-semibold text-[var(--fin-ink)]">¿Qué pasó con esta respuesta?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {MOTIVOS_REPORTE.map((m) => (
          <button
            key={m.clave}
            type="button"
            disabled={estado === 'enviando'}
            onClick={() => void enviar(m.clave)}
            className="min-h-10 rounded-[var(--fin-r-pill)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-2 text-[13px] font-medium text-[var(--fin-ink)] hover:bg-[var(--fin-card-hover)] disabled:opacity-50"
          >
            {m.etiqueta}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-[var(--fin-ink-soft)]">Al elegir, el equipo de LukApp recibe tu pregunta y esta respuesta para revisarla.</p>
      {estado === 'fallo' && <p role="alert" className="mt-1 text-[13px] text-[var(--fin-out)]">No se pudo enviar. Revisa tu conexión e inténtalo otra vez.</p>}
    </section>
  );
};
