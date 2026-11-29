import type { Transaction } from '../types';
import type { ParsedTransaction } from './parseTransaction';

/**
 * Rebuilds the parser's output shape from a stored row so editing can reuse
 * ConfirmSheet untouched. Everything is reported as high confidence because the
 * user already confirmed these values once — nothing here was guessed just now.
 */
export const comoParseado = (tx: Transaction): ParsedTransaction => ({
  kind: tx.kind,
  amount: tx.amountCop,
  category: tx.category,
  cuentaId: tx.cuentaId,
  description: tx.description,
  raw: tx.rawTranscript,
  confidence: 1,
  confianzaGranular: {
    monto: 1,
    tipo: 1,
    categoria: 1,
    cuenta: 1,
    metodo: 1,
  },
  needsReview: false,
  suggestedCategories: [tx.category, 'otros', 'comida', 'transporte']
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 3),
  signals: {
    amountSource: 'digits',
    kindSource: 'keyword',
    categorySource: 'keyword',
    cuentaSource: 'ninguna',
    paymentMethod: 'desconocido',
    recurringPattern: 'ninguno',
    ambiguousAmount: false,
    destinatario: null,
    ubicacion: null,
    tags: [],
  },
});
