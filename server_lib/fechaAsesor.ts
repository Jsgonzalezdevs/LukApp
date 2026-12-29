import { bogotaDate, diasRestantesDelMes, fechaCompleta, shiftMonth } from '../src/features/lukapp/lib/localDate.ts';

const quedan = (dias: number): string => {
  if (dias === 0) return 'hoy es el último día del mes';
  return dias === 1 ? 'después de hoy queda 1 día del mes' : `después de hoy quedan ${dias} días del mes`;
};

/**
 * El modelo no tiene reloj: sin esto, «este mes» o «el próximo pago» los
 * adivinaba. Los días restantes van ya contados porque también falla restando
 * fechas, y el día sale de Bogotá porque el servidor corre en UTC y desde las
 * 7 p. m. ya está en mañana.
 */
export const contextoFechaIA = (ahora: Date = new Date()): string => {
  const hoy = bogotaDate(ahora);
  const mes = hoy.slice(0, 7);
  const restantes = diasRestantesDelMes(hoy);
  const avisoIncompleto = restantes > 0 ? ' El mes en curso va incompleto: acláralo si lo comparas con meses completos.' : '';
  return `FECHA DE HOY en Colombia: ${fechaCompleta(hoy)} (${hoy}); ${quedan(restantes)}. «Este mes» es ${mes} y «el mes pasado» es ${shiftMonth(mes, -1)}.${avisoIncompleto}`;
};
