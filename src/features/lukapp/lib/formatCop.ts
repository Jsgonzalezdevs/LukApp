// Grouping is done by hand rather than through Intl so the output is identical
// across Node and every browser regardless of the ICU build available.
const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Colombian pesos, no decimals: 1234567 -> "$1.234.567". */
export const formatCop = (value: number): string => {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${groupThousands(String(Math.abs(rounded)))}`;
};

/** Formatea o enmascara la cifra si el Modo Privacidad está activo. */
export const formatCopOculto = (value: number, oculto?: boolean): string => {
  if (oculto) return '$ ••••••';
  return formatCop(value);
};

/** Same, prefixed with an explicit direction sign for ledger rows. */
export const formatSigned = (value: number, kind: 'gasto' | 'ingreso' | 'transferencia'): string =>
  `${kind === 'ingreso' ? '+' : kind === 'gasto' ? '−' : '↔'}${formatCop(Math.abs(value))}`;

/** Digits only, for a controlled numeric input: 1234567 -> "1.234.567". */
export const formatAmountInput = (value: number | null): string =>
  value === null ? '' : groupThousands(String(Math.abs(Math.round(value))));

/** Inverse of formatAmountInput — tolerates whatever grouping the user types. */
export const parseAmountInput = (text: string): number | null => {
  const digits = text.replace(/\D/g, '');
  if (digits === '') return null;
  const value = Number(digits);
  return Number.isFinite(value) && value > 0 ? value : null;
};

/**
 * Same, but zero is a legitimate answer.
 *
 * A movement of $0 is meaningless, so `parseAmountInput` rejects it. A *balance*
 * of $0 is not: emptying a pocket is an ordinary thing to do, and rejecting it
 * would leave the user unable to state the one balance they most need to record.
 */
export const parseSaldoInput = (text: string): number | null => {
  const digits = text.replace(/\D/g, '');
  if (digits === '') return null;
  const value = Number(digits);
  return Number.isFinite(value) && value >= 0 ? value : null;
};

/**
 * Mientras el usuario escribe un número, muestra los puntos separadores.
 *
 * Tolera cualquier entrada (con letras, puntos, comas, todo) y devuelve el
 * número con formato de miles: "1234567" -> "1.234.567".
 */
export const conPuntos = (texto: string): string => {
  const digitos = texto.replace(/\D/g, '');
  return digitos === '' ? '' : formatAmountInput(Number(digitos));
};

/**
 * Escribe el texto ya formateado directo en el input y deja el cursor al final.
 *
 * El teclado de Android mantiene una "composición" de lo que va tecleando; si React
 * reemplaza el valor después, el teclado vuelve a pegar lo ya escrito (1.420.000
 * terminaba como 1.002.040). Poniendo nosotros el mismo valor antes, React no lo
 * toca y el teclado no se confunde.
 */
export const fijarMontoEnInput = (
  input: { value: string; setSelectionRange: (inicio: number, fin: number) => void },
  formateado: string,
): void => {
  if (input.value !== formateado) input.value = formateado;
  const fin = formateado.length;
  try { input.setSelectionRange(fin, fin); } catch { /* algunos tipos de input no lo permiten */ }
};
