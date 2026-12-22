/**
 * La racha y su recordatorio en segundo plano.
 *
 * Se llama desde LukAppPanel en el mismo punto donde vivía este código, así
 * sus efectos corren en el mismo orden que antes.
 */
import { useEffect } from 'react';
import { useRecordatorioRacha } from '../data/usePreferencias';
import { useRacha } from '../data/useRacha';
import { useBonosRacha } from '../data/useBonosRacha';
import { verificarRecordatorioRacha } from '../lib/recordatorioRacha';
import type { Transaction } from '../types';

export const useRachaPanel = (userId: string | null, transacciones: Transaction[], today: string, listo = true) => {
  const { activo: recordatorioActivo, hora: recordatorioHora } = useRecordatorioRacha();
  const bonosRacha = useBonosRacha(userId);
  // El recordatorio usa la misma racha que se ve en pantalla, protectores incluidos.
  const { info: infoRacha } = useRacha(transacciones, today, bonosRacha, listo);

  // Verificación periódica del recordatorio de racha en segundo plano
  useEffect(() => {
    // Con el libro aún vacío avisaba «no has anotado» a quien sí lo había hecho.
    if (!listo || !recordatorioActivo) return;
    void verificarRecordatorioRacha(
      recordatorioActivo,
      recordatorioHora,
      infoRacha.anotadoHoy,
      infoRacha.rachaActual,
      today,
    );

    const intervalo = setInterval(() => {
      void verificarRecordatorioRacha(
        recordatorioActivo,
        recordatorioHora,
        infoRacha.anotadoHoy,
        infoRacha.rachaActual,
        today,
      );
    }, 15 * 60 * 1000);

    return () => clearInterval(intervalo);
  }, [recordatorioActivo, recordatorioHora, infoRacha.anotadoHoy, infoRacha.rachaActual, today, listo]);

  return { bonosRacha };
};
