/**
 * El período que se está mirando y sus totales.
 *
 * Se llama desde LukAppPanel en el mismo punto donde vivía este código, así
 * sus efectos corren en el mismo orden que antes.
 */
import { useEffect, useMemo, useState } from 'react';
import { byCategory, forPeriod, monthTotals } from '../lib/aggregate';
import { monthKey } from '../lib/localDate';
import { claveDePeriodo, etiquetaDePeriodo } from '../lib/periodo';
import type { useAjustesPeriodo } from '../data/usePreferencias';
import type { Transaction } from '../types';

export const usePeriodoActivo = (
  transacciones: Transaction[],
  today: string,
  thisMonth: string,
  periodoAjustes: ReturnType<typeof useAjustesPeriodo>,
) => {
  // El período activo. Para la configuración por defecto (mensual, sin
  // desfase) esto es exactamente lo que 'month' siempre fue: 'YYYY-MM'. Con
  // cualquier otra frecuencia es la clave que le corresponda (ver lib/periodo.ts).
  const [month, setMonth] = useState(() => claveDePeriodo(today, periodoAjustes.periodo));
  // Si la frecuencia cambia (p. ej. de mensual a semanal) desde el panel de
  // Ajustes, `month` se queda con una clave en el formato de la config
  // VIEJA -- una clave mensual como '2026-08' no significa nada bajo una
  // config semanal, y calcular su etiqueta/límites con la config nueva
  // producía basura ("undefined ago – NaN"). Reanclar al período de hoy bajo
  // la config nueva es además la UX correcta: cambiar la frecuencia debería
  // aterrizar en "esta semana", no dejarte viendo una clave inválida.
  useEffect(() => {
    setMonth(claveDePeriodo(today, periodoAjustes.periodo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodoAjustes.periodo]);
  // El período que contiene hoy: no se puede navegar más adelante que eso.
  const maxMonth = claveDePeriodo(today, periodoAjustes.periodo);
  const etiquetaPeriodoActivo = etiquetaDePeriodo(month, periodoAjustes.periodo);
  // El mes calendario real que contiene el período activo -- lo usan las
  // partes que a propósito se quedaron ancladas al mes calendario (GMF,
  // recurrentes, el resumen tipo Wrapped, las tendencias) sin importar la
  // frecuencia que el usuario haya elegido para el resto de la app.
  const mesCalendarioActivo =
    periodoAjustes.periodo.frecuencia === 'mensual'
      ? monthKey(month.length > 7 ? month : `${month}-01`)
      : thisMonth;

  const { totals, gastos, ingresos, delMes } = useMemo(() => {
    const mes = forPeriod(transacciones, month, periodoAjustes.periodo);
    const sorted = [...mes].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
    return {
      delMes: sorted,
      totals: monthTotals(mes),
      gastos: byCategory(mes, 'gasto'),
      ingresos: byCategory(mes, 'ingreso'),
    };
  }, [transacciones, month, periodoAjustes.periodo]);

  return { month, setMonth, maxMonth, etiquetaPeriodoActivo, mesCalendarioActivo, totals, gastos, ingresos, delMes };
};
