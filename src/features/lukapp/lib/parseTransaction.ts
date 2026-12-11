import { CATEGORY_LABELS } from '../types';
import type { CategoriaClave, Category, TxKind } from '../types';
import type { CategoriaPersonal } from '../categorias';
import { frasesDeCategorias } from './vocabularioUsuario';
import { LEXICO_VACIO } from './aprendizaje';
import type { LexicoAprendido } from './aprendizaje';
import type { Transaction } from '../types';
import { detectarRecurrencia } from './senalesAvanzadas';
import {
  buscarSimilar,
  calcularConfianzaGranular,
  type ConfianzaGranular,
} from './inteligenciaAvanzada';
import { normalizeNumericToken, normalizeWord, readNumberAt } from './numerals';
import { bogotaDate } from './localDate';
import {
  combinarInstrucciones,
  instruccionesVacias,
  leerInstrucciones,
  type InstruccionesDictadas,
} from './instruccionesDictado';
import {
  AMOUNT_CUES,
  CATEGORY_KEYWORDS,
  COUNT_NOUNS,
  INCOME_IMPLIED,
  KIND_PHRASES,
  MERCHANTS,
  MERCHANT_DISPLAY,
  PAYMENT_METHODS,
} from './vocabulary';

export type AmountSource = 'digits' | 'digits+scale' | 'words' | 'slang' | 'none';
export type KindSource = 'keyword' | 'morphology' | 'category-implied' | 'default';

const DIAS_SEMANA = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};
const MESES_ANO = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};

/**
 * How the account was decided. `preposicion` is the strong case — "a
 * Bancolombia", "desde Nequi" — where the sentence says the word is a
 * destination or an origin rather than merely mentioning it.
 */
export type CuentaSource = 'preposicion' | 'nombre' | 'ninguna';

/** An account the text may refer to by name. */
export interface CuentaConocida {
  id: string;
  nombre: string;
}
export type CategorySource = 'usuario' | 'merchant' | 'aprendida' | 'keyword' | 'default';
export type PaymentMethod =
  | 'tarjeta_credito'
  | 'tarjeta_debito'
  | 'billetera_digital'
  | 'transferencia_bancaria'
  | 'efectivo'
  | 'cheque'
  | 'cripto'
  | 'desconocido';

/**
 * Limpia muletillas y frases conversacionales de dictado de voz para dejar
 * una descripción específica, limpia y concisa (ej. "Me compré un café con mi tarjeta" -> "Café",
 * "Compré con mi tarjeta de crédito unas banderitas que me costaron 16 mil" -> "Banderitas").
 */
export const limpiarDescripcionFinanciera = (desc: string): string => {
  if (!desc) return '';
  let t = desc.trim().replace(/^[,.\-•\s]+|[,.\-•\s]+$/g, '').trim();

  // 1. Corregir error común de transcripción "Me pagar" -> "Pago"
  t = t.replace(/^me\s+pagar\b/i, 'Pago');

  let prev = '';
  let iterations = 0;
  while (prev !== t && iterations < 6) {
    prev = t;
    iterations++;

    // Saludos, muletillas y frases introductorias
    t = t.replace(
      /^(?:hola\s+|buenas(?:\s+tardes|\s+dias|\s+días|\s+noches)?\s+|porfa(?:vor)?\s+|oye\s+|mira\s+|anota(?:me)?(?:\s+que)?\s+|registra(?:\s+que)?\s+|guarda(?:\s+que)?\s+|pon(?:me)?(?:\s+ahi|\s+ahí)?\s+|escribe(?:\s+que)?\s+)/i,
      '',
    );

    // Verbos de acción / compra / consumo al inicio
    t = t.replace(
      /^(?:me\s+)?(?:compre|compré|gaste|gasté|pague|pagué|adquiri|adquirí|pedi|pedí|anote|anoté|tome|tomé|comi|comí|tanquie|tanquié|tanquee|tanqueé|recargue|recargué|abone|aboné|cancele|cancelé|meti|metí|saque|saqué|puse)\s+(?:con\s+(?:(?:mi|la|el|una|un|mis)\s+)?(?:tarjeta(?:\s+de\s+(?:credito|crédito|debito|débito))?|de\s+(?:credito|crédito|debito|débito)|efectivo|nequi|daviplata|bancolombia|nu|nubank)\s+)?/i,
      '',
    );
    t = t.replace(/^(?:pago|compra|gasto)\s+de\s+/i, '');
    t = t.replace(/^(?:me\s+costo|me\s+costó|me\s+valio|me\s+valió|me\s+salio|me\s+salió)\s+/i, '');

    // Métodos de pago en cualquier parte
    t = t.replace(
      /\b(?:con\s+)?(?:(?:mi|la|el|mis)\s+)?(?:tarjeta(?:\s+de\s+(?:credito|crédito|debito|débito))?|de\s+(?:credito|crédito|debito|débito)|efectivo|plata\s+en\s+mano|transferencia|nequi|daviplata|bancolombia|nu|nubank|banco)\b/gi,
      '',
    );

    // Coletillas de costo/precio ("que me costaron", "que valieron", etc.)
    t = t.replace(
      /\s+(?:y\s+)?que\s+(?:me\s+)?(?:costaron|costo|costó|valieron|valio|valió|salieron|salio|salió)(?:\s+en)?(?:\s+y)?$/i,
      '',
    );
    t = t.replace(
      /\s+(?:que|y)\s+(?:me\s+)?(?:costaron|costo|costó|valieron|valio|valió|salieron|salio|salió)(?:\s+en)?\s*$/i,
      '',
    );
    t = t.replace(/\s+(?:por\s+valor\s+de|por|por\s+un\s+valor\s+de)$/i, '');

    // Muletillas de cierre de voz ('y ya', 'en total', 'y listo')
    t = t.replace(
      /\s+(?:y\s+ya|y\s+listo|eso\s+fue\s+todo|en\s+total|mas\s+o\s+menos|más\s+o\s+menos|aproximadamente)$/i,
      '',
    );

    // Coletillas de moneda / unidades sueltas al final
    t = t.replace(/\s+(?:que\s+)?pesos?(?:\s+[Ee]n\s+(?:\w+\s+)?mil\s+pesos?)?$/i, '');
    t = t.replace(/\s+en\s+(?:\w+\s+)?(?:mil|millones|millón|lucas|palos)(?:\s+pesos?)?$/i, '');
    t = t.replace(/\s+(?:y\s+)?pesos?$/i, '');
    t = t.replace(/\s+(?:que\s+)?pesos?\s+como\s+\w+$/i, '');
    // Si el monto ya fue extraído, "pesos" puede quedar al inicio de una
    // descripción ("1.500 pesos en Amparo"). No es parte del comercio.
    t = t.replace(/^pesos?\s+/i, '');

    // Artículos al inicio
    t = t.replace(/^(?:un|una|unos|unas)\s+/i, '');
    t = t.replace(/^(?:el|la|los|las)\s+(?=factura|recibo|cuenta|arriendo|pago|cuota|tarjeta|moto|carro|auto|camioneta|mercado|almuerzo|desayuno|cena|gasolina)/i, '');

    // Preposiciones y conectores huérfanos al final o al inicio
    t = t.replace(/\s+(?:con|de|y|en|por|para|a|que)\s*$/i, '');
    t = t.replace(/^(?:con|de|y|en|por|para|a|que)\s+/i, '');

    // Limpieza de espacios y puntuación
    t = t.replace(/\s+/g, ' ').trim();
    t = t.replace(/^[,.\-•\s]+|[,.\-•\s]+$/g, '').trim();
  }

  const STOPWORDS_RESIDUALS = new Set([
    'me', 'te', 'se', 'le', 'nos', 'de', 'en', 'un', 'una', 'el', 'la', 'los', 'las',
    'por', 'para', 'con', 'y', 'o', 'que', 'mi', 'mis', 'tu', 'tus', 'su', 'sus'
  ]);

  if (!t || t.length < 2 || STOPWORDS_RESIDUALS.has(t.toLowerCase())) {
    return '';
  }

  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Limpia el texto escaneado por OCR (comprobantes Nequi, Bancolombia, facturas)
 * para extraer mensajes o nombres reales sin basura de plantilla (ej. "Del movimiento < (O Envío Realizado...").
 */
export const limpiarOCRDescripcion = (
  raw: string,
  categoryLabel: string,
  destinatario?: string,
): string => {
  let text = raw.replace(/^\[OCR\]/i, '').trim();

  // 1. Mensaje o motivo explícito en el comprobante
  const msgMatch = text.match(
    /(?:mensaje|motivo|concepto|detalle|nota|conversación|conversacion)\s*:?\s*([\s\S]+?)(?:\s+(?:valor|fecha|costo|referencia|aprobado|hora|desde|hacia|¿cuánto\?|cuanto|numero|número|disponible|comprobante|escanea|nequi|bancolombia)|$)/i,
  );
  if (msgMatch && msgMatch[1]) {
    const msg = msgMatch[1].trim();
    const msgLower = msg.toLowerCase();
    if (
      msg.length >= 3 &&
      !msgLower.includes('del movimiento') &&
      !msgLower.includes('escanea') &&
      !msgLower.includes('comprobante') &&
      !msgLower.includes('envio realizado') &&
      !msgLower.includes('envío realizado')
    ) {
      return msg.charAt(0).toUpperCase() + msg.slice(1);
    }
  }

  // 2. Si se detectó destinatario explícito válido
  if (destinatario && destinatario.trim().length >= 2) {
    const dest = destinatario.trim();
    const destLower = dest.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const NOISE_DEST = ['nequi', 'bancolombia', 'daviplata', 'comprobante', 'movimiento', 'envio', 'realizado', 'lizado', 'exitoso', 'detalle', 'verificar', 'instante'];
    if (!NOISE_DEST.some((p) => destLower.includes(p))) {
      return `Envío a ${dest.charAt(0).toUpperCase() + dest.slice(1)}`;
    }
  }

  // 3. Limpieza de texto de plantilla y caracteres ruidosos de Tesseract
  let limpia = text
    .replace(/(?:comprobante\s+de\s+pago|envío\s+realizado|envio\s+realizado|transferencia\s+exitosa|transacción\s+exitosa|transaccion\s+exitosa)/gi, '')
    .replace(/detalle\s+del\s+movimiento|del\s+movimiento/gi, '')
    .replace(/escanea\s+este\s+qr[\s\S]*/gi, '')
    .replace(/escenea\s+este\s+or[\s\S]*/gi, '')
    .replace(/número\s+nequi\s*\d+|numero\s+nequi\s*\d+/gi, '')
    .replace(/referencia\s*[a-z0-9]+/gi, '')
    .replace(/fecha\s+[\d\s\w:.]+/gi, '')
    .replace(/valor\s*\$?\s*[\d.,]+/gi, '')
    .replace(/disponible\s*\$?\s*[\d.,]+/gi, '')
    .replace(/costo\s+de\s+la\s+transacción.*/gi, '')
    .replace(/cta\.?\s*(?:origen|destino).*/gi, '')
    .replace(/oro\s+\d+.*|o\s+i\s+e\s+h\s+r.*/gi, '')
    .replace(/[<>=_()¡!|—•]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const PALABRAS_BASURA_OCR = new Set([
    'del', 'los', 'las', 'con', 'por', 'para', 'este', 'esta', 'nequi', 'bancolombia', 'daviplata',
    'oro', 'envio', 'envío', 'realizado', 'escanea', 'escenea', 'qr', 'or', 'verificar', 'instante',
    'conversacion', 'conversación', 'comprobante', 'movimiento', 'detalle', 'pago', 'exitosa', 'exitoso'
  ]);

  const palabrasLimpias = limpia
    .split(' ')
    .filter((w) => {
      const norm = w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return w.length > 2 && !PALABRAS_BASURA_OCR.has(norm);
    });

  const textoFinal = palabrasLimpias.join(' ').trim();
  if (textoFinal.length >= 3 && !/^\d+$/.test(textoFinal)) {
    return textoFinal.charAt(0).toUpperCase() + textoFinal.slice(1);
  }

  // 4. Si todo lo extraído era ruido de plantilla, usar la etiqueta legible de la categoría
  return categoryLabel;
};

export interface ParsedTransaction {
  kind: TxKind;
  amount: number | null;
  /**
   * The parser itself only ever produces a built-in — it matches vocabulary, it
   * does not invent keys. The type is wider because this same shape is the edit
   * buffer for an existing movement, which may well be filed under a category
   * the user created, and narrowing here would silently drop it on every edit.
   */
  category: CategoriaClave;
  /** Which balance the text named, when it named one. */
  cuentaId: string | null;
  description: string;
  /** The untouched input, always. A mis-parse must stay reconstructable. */
  raw: string;
  /** Extracted date override in YYYY-MM-DD format, e.g. from 'ayer' or 'anoche'. */
  dateOverride?: string;
  cuotasTotal?: number | null;
  cuotaCop?: number | null;
  confidence: number;
  confianzaGranular: ConfianzaGranular;
  needsReview: boolean;
  signals: {
    amountSource: AmountSource;
    kindSource: KindSource;
    categorySource: CategorySource;
    cuentaSource: CuentaSource;
    paymentMethod: PaymentMethod;
    recurringPattern: 'diario' | 'semanal' | 'mensual' | 'anual' | 'ninguno';
    /** More than one viable amount was found. */
    ambiguousAmount: boolean;
    destinatario: string | null;
    ubicacion: string | null;
    tags: string[];
  };
  suggestedCategories: CategoriaClave[];
  /**
   * Lo que la persona ORDENÓ dentro del dictado («anótalo en mascotas», «sácalo
   * de Nequi»). La confirmación lo muestra para que vea que se le hizo caso, o
   * que pidió algo que no existe.
   */
  instrucciones?: InstruccionesDictadas;
}

interface Token {
  raw: string;
  norm: string;
}

interface Candidate {
  value: number;
  start: number;
  end: number;
  score: number;
  hasScale: boolean;
  usedDigits: boolean;
  usedWords: boolean;
  usedSlang: boolean;
}

const WEIGHTS = {
  amount: 0.5,
  kindKeyword: 0.3,
  kindImplied: 0.15,
  // Una categoría que el usuario nombró expresamente vale como una marca: es una
  // señal explícita suya, no una adivinanza de una lista genérica.
  userCategory: 0.2,
  merchant: 0.2,
  // Lo aprendido del historial pesa más que la lista genérica —es lo que TÚ
  // haces— pero menos que una señal explícita del momento.
  learned: 0.16,
  categoryKeyword: 0.12,
  ambiguityPenalty: 0.1,
};

const REVIEW_THRESHOLD = 0.7;

/**
 * Splits on whitespace and strips surrounding punctuation, then normalizes each
 * token individually. Per-token normalization is deliberate: de-accenting changes
 * string length, so any offset computed against a whole-string normalized copy
 * would drift for everything after the first accented character.
 */
export const tokenize = (input: string): Token[] => {
  const out: Token[] = [];

  for (const piece of input.split(/\s+/)) {
    if (!piece) continue;

    let trimmed = piece.replace(/^[^\p{L}\p{N}$]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');

    if (!trimmed && piece.includes('$')) {
      trimmed = '$';
    }

    if (!trimmed) continue;

    for (const norm of normalizeNumericToken(normalizeWord(trimmed))) {
      if (norm) out.push({ raw: trimmed, norm });
    }
  }

  return out;
};

/** Normalización de frase completa para reconocer etiquetas del comprobante. */
const normalizarTextoOCR = (texto: string): string =>
  normalizeWord(texto).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

interface CompraACuotasOCR {
  totalCop: number;
  cuotas: number;
  cuotaCop: number;
  comercio: string;
}

interface CuotasVoz {
  cuotas: number;
  indices: number[];
}

/**
 * «A seis cuotas» contiene un número, pero ese número no es dinero. Detectarlo
 * antes de buscar montos evita que el seis compita con el precio y permite
 * guardar la financiación dicha por voz sin ensuciar la descripción.
 */
const cuotasDesdeVoz = (tokens: readonly Token[]): CuotasVoz | null => {
  const normas = tokens.map((token) => token.norm);
  for (let i = 0; i < normas.length - 2; i += 1) {
    if (normas[i] !== 'a' && normas[i] !== 'en') continue;
    const leido = readNumberAt(normas, i + 1);
    if (!leido || leido.value < 2 || leido.value > 120 || !Number.isInteger(leido.value)) continue;
    if (!/^cuotas?$/.test(normas[leido.next] ?? '')) continue;
    return {
      cuotas: leido.value,
      indices: Array.from({ length: leido.next - i + 1 }, (_, desplazamiento) => i + desplazamiento),
    };
  }
  return null;
};

/**
 * En el detalle de una compra a cuotas el último monto es la cuota, no la
 * compra. El OCR no conoce esa jerarquía visual y por eso hay que leer la
 * frase completa antes de escoger el número que aparece más cerca al final.
 */
const compraACuotasDesdeOCR = (raw: string): CompraACuotasOCR | null => {
  if (!raw.startsWith('[OCR]')) return null;
  const match = /\$\s*([\d.]+(?:,\d{2})?)\s+en\s+(\d{1,2})\s*[x×]\s*(?:de\s*)?\$\s*([\d.]+(?:,\d{2})?)/i.exec(raw);
  if (!match || match.index === undefined) return null;

  const totalCop = Number(match[1].replace(/\./g, '').replace(',', '.'));
  const cuotas = Number(match[2]);
  const cuotaCop = Number(match[3].replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(totalCop) || totalCop <= 0 || !Number.isInteger(cuotas) || cuotas < 2) return null;

  const prefijo = raw
    .slice(0, match.index)
    .replace(/^\[OCR\]\s*/i, '')
    .replace(/\b\d{1,2}:\d{2}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Los iconos del comprobante (red, batería, botones) suelen quedar como
  // cifras y símbolos antes del comercio. Conservamos desde la primera letra:
  // “0 62 < € 00 00 Bold Sa*Platzi” pasa a “Bold Sa*Platzi”.
  const inicioComercio = prefijo.search(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/);
  const comercio = (inicioComercio >= 0 ? prefijo.slice(inicioComercio) : prefijo)
    .replace(/^[-–—:]+|[-–—:]+$/g, '')
    .trim();
  return { totalCop: Math.round(totalCop), cuotas, cuotaCop: Math.round(cuotaCop), comercio };
};

/** Every maximal numeral in the input, with the token span it occupies. */
export const findAmountCandidates = (tokens: readonly Token[]): Candidate[] => {
  const norms = tokens.map((t) => t.norm);
  const out: Candidate[] = [];

  let i = 0;
  while (i < norms.length) {
    const match = readNumberAt(norms, i);
    if (!match) {
      i += 1;
      continue;
    }

    const before = i > 0 ? norms[i - 1] : undefined;
    const after = norms[match.next];

    let score = 0;
    if (match.hasScale) score += 3;
    if (match.value >= 1000) score += 2;

    // En facturas y comprobantes suele haber fecha, referencia y número de
    // cuenta antes del dinero. Estas etiquetas hacen que el total real gane
    // sobre esos números incidentales.
    const STRONG_CUES = new Set([
      '$', 'usd', 'cop', 'cuanto', 'valor', 'total', 'importe', 'monto', 'pagado', 'recibido',
    ]);
    if (before) {
      if (AMOUNT_CUES.has(before)) score += 5;
      if (STRONG_CUES.has(before)) score += 15;
    }

    // If the actual typed token contained a currency symbol, it's almost certainly the amount
    for (let k = i; k < match.next; k++) {
      if (
        tokens[k].raw.includes('$') ||
        tokens[k].raw.toLowerCase().includes('usd') ||
        tokens[k].raw.toLowerCase().includes('cop')
      ) {
        score += 15;
        break;
      }
    }

    // MEGA UPGRADE: Multidivisa Automática
    let finalValue = match.value;
    let endToken = match.next;
    const isUSD = after === 'usd' || after === 'dolares' || after === 'dolar';
    const isEUR =
      after === 'eur' ||
      after === 'euros' ||
      after === 'euro' ||
      tokens[match.next - 1]?.raw.includes('€');
    if (isUSD) {
      finalValue = match.value * 4000;
      score += 15; // Mentioning "dolares" is a huge amount cue
      endToken += 1; // Consume the currency word
    } else if (isEUR) {
      finalValue = match.value * 4400;
      score += 15;
      if (after === 'eur' || after === 'euros' || after === 'euro') endToken += 1;
    }

    // "compré 2 pizzas por 30 mil" — the 2 is a quantity, not the amount.
    if (after && COUNT_NOUNS.has(after)) score -= 6;

    // "un café / una empanada" — "un/una/uno" is an indefinite article, not $1 COP
    if (match.value === 1 && match.usedWords && !match.hasScale) {
      const isExplicitOneCurrency =
        after === 'peso' ||
        after === 'pesos' ||
        after === 'dolar' ||
        after === 'dolares' ||
        after === 'usd' ||
        after === 'cop' ||
        after === 'euro' ||
        after === 'euros';
      if (!isExplicitOneCurrency) {
        score -= 10;
      }
    }

    out.push({
      value: finalValue,
      start: i,
      end: endToken,
      score,
      hasScale: match.hasScale,
      usedDigits: match.usedDigits,
      usedWords: match.usedWords,
      usedSlang: match.usedSlang,
    });

    i = endToken;
  }

  return out;
};

const pickBest = (candidates: readonly Candidate[]): Candidate | null => {
  if (candidates.length === 0) return null;

  const valid = candidates.filter((c) => c.score >= 0);
  if (valid.length === 0) {
    // If all candidates are heavily penalized (e.g. bare "un café"), do not pick a bogus amount
    const nonBogus = candidates.filter((c) => !(c.value === 1 && c.usedWords && !c.hasScale));
    if (nonBogus.length === 0) return null;
    return nonBogus.reduce((best, c) => (c.score > best.score ? c : best));
  }

  return valid.reduce((best, c) => {
    if (c.score !== best.score) return c.score > best.score ? c : best;
    if (c.hasScale !== best.hasScale) return c.hasScale ? c : best;
    if (c.value !== best.value) return c.value > best.value ? c : best;
    return best;
  });
};

const classifyAmountSource = (c: Candidate): AmountSource => {
  if (c.usedSlang) return 'slang';
  if (c.usedDigits && c.hasScale) return 'digits+scale';
  if (c.usedWords && !c.usedDigits) return 'words';
  return 'digits';
};

/** Strips a plural suffix so `clases` finds the `clase` keyword. Kept
 *  conservative: only long tokens, and only after an exact lookup failed. */
const lookupWithStem = <T>(table: Record<string, T>, norm: string): T | undefined => {
  const exact = table[norm];
  if (exact !== undefined) return exact;
  if (norm.length <= 4) return undefined;
  if (norm.endsWith('es')) {
    const stem = table[norm.slice(0, -2)];
    if (stem !== undefined) return stem;
  }
  if (norm.endsWith('s')) return table[norm.slice(0, -1)];
  return undefined;
};

const MORPHOLOGICAL_INCOME = /(aron|eron|ieron)$/;

/**
 * Words that turn a mention into a direction.
 *
 * "me transfirieron 20 mil A BANCOLOMBIA" says where the money landed; a bare
 * "Bancolombia" might just be part of a description. Both are accepted, but a
 * prepositional match wins when the sentence offers more than one.
 */
const PREPOSICIONES_DE_CUENTA = new Set([
  'a',
  'al',
  'de',
  'del',
  'en',
  'desde',
  'con',
  'hacia',
  'para',
  'hasta',
  'por',
]);

const ACCOUNT_DETERMINERS = new Set([
  'mi',
  'tu',
  'su',
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
]);

interface CuentaHallada {
  id: string;
  start: number;
  end: number;
  source: CuentaSource;
}

/**
 * Finds an account named in the text.
 *
 * Longest name first, so "Banco de Bogotá" is never resolved as a stray "Banco"
 * when both exist. Matching is on normalized tokens — the same normalization the
 * rest of the parser uses — so accents and casing are already handled, and it is
 * whole-token equality rather than substring: "NU" must not match inside
 * "nunca".
 */
const buscarCuenta = (
  tokens: readonly Token[],
  consumed: readonly boolean[],
  cuentas: readonly CuentaConocida[],
): CuentaHallada | null => {
  const candidatas = cuentas
    .map((c) => ({
      id: c.id,
      seq: c.nombre.split(/\s+/).map(normalizeWord).filter(Boolean),
    }))
    .filter((c) => c.seq.length > 0)
    .sort((a, b) => b.seq.length - a.seq.length);

  const hallazgos: CuentaHallada[] = [];

  for (const candidata of candidatas) {
    const span = candidata.seq.length;
    for (let i = 0; i + span <= tokens.length; i += 1) {
      let calza = true;
      for (let k = 0; k < span; k += 1) {
        if (consumed[i + k] || tokens[i + k].norm !== candidata.seq[k]) {
          calza = false;
          break;
        }
      }
      if (!calza) continue;

      // Overlapping a longer name already found means this is a fragment of it.
      if (hallazgos.some((h) => i < h.end && i + span > h.start)) continue;

      let start = i;
      let source: CuentaSource = 'nombre';

      if (i > 0 && !consumed[i - 1]) {
        const prev1 = tokens[i - 1].norm;
        if (PREPOSICIONES_DE_CUENTA.has(prev1)) {
          start = i - 1;
          source = 'preposicion';
        } else if (ACCOUNT_DETERMINERS.has(prev1) && i > 1 && !consumed[i - 2]) {
          const prev2 = tokens[i - 2].norm;
          if (PREPOSICIONES_DE_CUENTA.has(prev2)) {
            start = i - 2;
            source = 'preposicion';
          }
        }
      }

      hallazgos.push({
        id: candidata.id,
        start,
        end: i + span,
        source,
      });
    }
  }

  if (hallazgos.length === 0) return null;
  return hallazgos.find((h) => h.source === 'preposicion') ?? hallazgos[0];
};

const detectAndConsumePaymentMethod = (
  tokens: readonly Token[],
  consumed: boolean[],
): PaymentMethod => {
  for (let i = 0; i < tokens.length; i++) {
    if (consumed[i]) continue;
    const method = PAYMENT_METHODS[tokens[i].norm];
    if (method) {
      consumed[i] = true;

      // Consumir preposiciones y artículos que preceden ("con mi", "en", "por la", "con la de")
      let p = i - 1;
      while (
        p >= 0 &&
        !consumed[p] &&
        ['con', 'en', 'por', 'usando', 'mi', 'la', 'el', 'una', 'un', 'mis', 'de', 'mediante'].includes(tokens[p].norm)
      ) {
        consumed[p] = true;
        p--;
      }

      // Consumir calificadores que siguen ("de credito", "de debito", "virtual", "fisica")
      let n = i + 1;
      if (n < tokens.length && !consumed[n] && tokens[n].norm === 'de') {
        if (
          n + 1 < tokens.length &&
          !consumed[n + 1] &&
          ['credito', 'debito', 'ahorros', 'corriente'].includes(tokens[n + 1].norm)
        ) {
          consumed[n] = true;
          consumed[n + 1] = true;
          n += 2;
        }
      } else if (
        n < tokens.length &&
        !consumed[n] &&
        ['credito', 'debito', 'digital', 'virtual', 'fisica'].includes(tokens[n].norm)
      ) {
        consumed[n] = true;
        n++;
      }

      return method as PaymentMethod;
    }
  }
  return 'desconocido';
};

/**
 * Lo mínimo que puede medir una descripción para que el Oráculo se fíe de ella.
 *
 * El Oráculo hereda el monto de un apunte viejo cuando el dictado no trae
 * cifra, y eso es útil de verdad: dices "almuerzo" y ya sabe que son 13.500.
 * Pero comparaba por trozos de letras y sin piso de largo, así que una palabra
 * suelta cazaba con cualquier apunte por pura coincidencia —"Gracias" contra la
 * "as" de otra descripción— y le copiaba el monto. Whisper devuelve justamente
 * "Gracias" cuando le llega silencio, así que apagar el micrófono sin hablar
 * inventaba un gasto que nadie hizo.
 */
const MINIMO_ORACULO = 4;

/**
 * Si `texto` menciona `buscado` como palabra entera.
 *
 * Por palabra y no por trozo: "as" dentro de "Gracias" no es una mención, es una
 * casualidad de letras.
 */
const mencionaEntera = (texto: string, buscado: string): boolean => {
  const aguja = buscado.trim().toLowerCase();
  if (aguja.length < MINIMO_ORACULO) return false;
  const escapada = aguja.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\W)${escapada}(\\W|$)`, 'i').test(texto.toLowerCase());
};

export const parseTransaction = (
  raw: string,
  /**
   * Optional so every caller that does not care about attribution keeps working
   * — and so the parser stays a pure function of its inputs rather than reaching
   * for app state.
   */
  cuentas: readonly CuentaConocida[] = [],
  /**
   * Las categorías que el usuario creó. Se reconocen por su nombre y ganan sobre
   * las adivinanzas de fábrica: es su taxonomía, dicha explícitamente.
   */
  categorias: readonly CategoriaPersonal[] = [],
  /**
   * Lo aprendido del historial: qué categoría suele tener cada palabra para este
   * usuario. Gana sobre la lista genérica de fábrica, pero no sobre lo que dijo
   * explícitamente (una categoría nombrada o una marca conocida).
   */
  lexico: LexicoAprendido = LEXICO_VACIO,
  transacciones: readonly Transaction[] = [],
  /**
   * Órdenes dichas en otra parte del mismo dictado y que valen también para
   * este movimiento («…y 10 mil en leche, anótalos en mercado»). Lo que se diga
   * dentro de este movimiento gana.
   */
  heredadas: InstruccionesDictadas | null = null,
): ParsedTransaction => {
  const tokens = tokenize(raw);
  const consumed = new Array<boolean>(tokens.length).fill(false);
  const compraACuotasOCR = compraACuotasDesdeOCR(raw);
  const compraACuotasVoz = raw.startsWith('[OCR]') ? null : cuotasDesdeVoz(tokens);
  for (const indice of compraACuotasVoz?.indices ?? []) consumed[indice] = true;

  // 0 — Las órdenes («anótalo en mascotas», «sácalo de Nequi»). Se leen antes
  // que todo lo demás porque lo que la persona pidió no se adivina: se obedece.
  // Sus palabras se consumen para que no terminen en la descripción ni las
  // tome otra etapa por un comercio o una categoría.
  const candidatosCrudos = findAmountCandidates(tokens);
  const esMonto = tokens.map((_, k) =>
    candidatosCrudos.some(
      (c) => (c.hasScale || c.usedDigits || c.usedSlang) && k >= c.start && k < c.end,
    ),
  );
  const lecturaOrdenes = raw.startsWith('[OCR]')
    ? null
    : leerInstrucciones(tokens, raw, cuentas, categorias, esMonto);
  const instrucciones = combinarInstrucciones(
    lecturaOrdenes?.instrucciones ?? instruccionesVacias(),
    heredadas,
  );
  const enOrden = new Set(lecturaOrdenes?.indices ?? []);
  for (const indice of enOrden) consumed[indice] = true;

  // 1 — Amount. Extracted FIRST, and its tokens are removed from everything
  // downstream, so the category matcher can never see `mil` and the description
  // never repeats the number.
  const candidates = candidatosCrudos.filter(
    (candidato) =>
      !compraACuotasVoz?.indices.some(
        (indice) => indice >= candidato.start && indice < candidato.end,
      ) && !Array.from({ length: candidato.end - candidato.start }, (_, d) => candidato.start + d).some((k) => enOrden.has(k)),
  );

  // MEGA UPGRADE 6: Fraction Math
  let fractionMultiplier = 1;
  const rawLowerForMath = raw.toLowerCase();
  if (rawLowerForMath.includes('la mitad de') || rawLowerForMath.includes('mitad de'))
    fractionMultiplier = 0.5;
  else if (rawLowerForMath.includes('un tercio de') || rawLowerForMath.includes('tercera parte de'))
    fractionMultiplier = 1 / 3;
  else if (rawLowerForMath.includes('un cuarto de') || rawLowerForMath.includes('cuarta parte de'))
    fractionMultiplier = 0.25;
  else if (rawLowerForMath.includes('el doble de')) fractionMultiplier = 2;
  else if (rawLowerForMath.includes('el triple de')) fractionMultiplier = 3;

  // Upgrade 1: Sumar múltiples montos unidos por conjunciones ("20 mil y 3 mil")
  let amount: number | null = null;
  let best = pickBest(candidates);

  if (best) {
    const valid = candidates.filter((c) => c.score >= 0).sort((a, b) => a.start - b.start);

    // Check if best is part of a conjoined chain
    const CONJUNCTIONS = new Set(['y', 'e', 'mas', 'más', 'con', 'propina', 'de']);

    // We will find chains of conjoined valid amounts
    let bestChainTotal = 0;
    let bestChainIndices: number[] = [];
    let bestChainScore = -Infinity;

    for (let startIdx = 0; startIdx < valid.length; startIdx++) {
      let chainTotal = valid[startIdx].value;
      let chainIndices: number[] = [];
      let chainMaxScore = valid[startIdx].score;
      for (let j = valid[startIdx].start; j < valid[startIdx].end; j++) chainIndices.push(j);

      let curr = valid[startIdx];
      for (let i = startIdx + 1; i < valid.length; i++) {
        const next = valid[i];
        if (next.start - curr.end <= 2) {
          const middle = tokens.slice(curr.end, next.start).map((t) => t.norm);
          if (middle.length === 0 || middle.some((t) => CONJUNCTIONS.has(t))) {
            chainTotal += next.value;
            chainMaxScore = Math.max(chainMaxScore, next.score);
            for (let j = curr.end; j < next.end; j++) chainIndices.push(j);
            curr = next;
          } else {
            break;
          }
        } else {
          break;
        }
      }
      if (chainTotal > bestChainTotal) {
        bestChainTotal = chainTotal;
        bestChainIndices = chainIndices;
        bestChainScore = chainMaxScore;
      }
    }

    if (bestChainTotal > best.value && bestChainScore >= best.score) {
      amount = Math.round(bestChainTotal * fractionMultiplier);
      for (const idx of bestChainIndices) consumed[idx] = true;
      // Note: we might have consumed the middle tokens too!
      // Actually let's manually consume the middle tokens.
      let curr = valid.find((v) => v.start === bestChainIndices[0])!;
      for (let i = valid.indexOf(curr) + 1; i < valid.length; i++) {
        const next = valid[i];
        if (bestChainIndices.includes(next.start)) {
          for (let j = curr.end; j < next.start; j++) consumed[j] = true;
          curr = next;
        }
      }
    } else {
      amount = Math.round(best.value * fractionMultiplier);
      for (let i = best.start; i < best.end; i += 1) consumed[i] = true;
    }

    // Consume preceding AMOUNT_CUE ("por", "vale", "son")
    const firstStart = bestChainTotal > best.value ? bestChainIndices[0] : best.start;
    if (firstStart > 0 && AMOUNT_CUES.has(tokens[firstStart - 1].norm)) {
      consumed[firstStart - 1] = true;
    }
  }

  // Una compra a cuotas presenta dos precios. El total es el que representa
  // la deuda/costo de la compra; la cuota solo explica cómo se pagará.
  if (compraACuotasOCR) amount = compraACuotasOCR.totalCop;

  const available = () =>
    tokens.map((t, index) => ({ ...t, index })).filter((t) => !consumed[t.index]);

  // 2 — Direction. Longest phrase first, so "me costó" (expense) is never
  // mistaken for the income sense of a leading "me".
  let kind: TxKind = 'gasto';
  let kindSource: KindSource = 'default';

  // Find ALL kind phrase matches to eliminate redundant fillers
  const kindMatches: { kind: TxKind; startIndex: number; endIndex: number }[] = [];

  for (let i = 0; i < tokens.length; i++) {
    for (const phrase of KIND_PHRASES) {
      const span = phrase.seq.length;
      if (i + span <= tokens.length) {
        if (phrase.seq.every((s, k) => tokens[i + k].norm === s && !enOrden.has(i + k))) {
          kindMatches.push({
            kind: phrase.kind,
            startIndex: i,
            endIndex: i + span,
          });
          // Move `i` forward by the length of the matched phrase
          i += span - 1;
          break; // break the KIND_PHRASES loop, continue outer forKind loop
        }
      }
    }
  }

  if (kindMatches.length > 0) {
    kind = kindMatches[0].kind;
    kindSource = 'keyword';

    // We KEEP the first kind phrase in the description (so it starts naturally: "Me compre..."),
    // but we CONSUME all subsequent redundant kind phrases ("pague", "me costo").
    for (let m = 1; m < kindMatches.length; m++) {
      for (let k = kindMatches[m].startIndex; k < kindMatches[m].endIndex; k++) {
        consumed[k] = true;
      }
    }
  }

  if (raw.startsWith('[OCR]')) {
    const ocrNormalizado = normalizarTextoOCR(raw);
    const esIngresoEnComprobante = /\b(?:transferencia|pago|abono|deposito|dinero|saldo) recibid[oa]\b|\bingreso\b|\bcredito aplicado\b|\bsaldo a favor\b/.test(
      ocrNormalizado,
    );
    const esEgresoEnComprobante = /\b(?:envio|transferencia|pago) realizad[oa]\b|\benviado(?:\s+a)?\b|\bde\s+d[oó]nde\s+sali[oó]\b|\bcompra aprobada\b|\bdebito\b|\bcobro exitoso\b|\btotal a pagar\b|\bgracias por su compra\b/.test(
      ocrNormalizado,
    );
    if (esIngresoEnComprobante || esEgresoEnComprobante) {
      kind = esIngresoEnComprobante ? 'ingreso' : 'gasto';
      // La dirección impresa por el comprobante tiene prioridad sobre una
      // palabra aislada que Tesseract haya confundido con un verbo de voz.
      kindSource = 'keyword';
    }
  }

  if (kindSource === 'default') {
    // Generalizes past the phrase table: dictation produces conjugations nobody
    // enumerated. Only the income direction is inferred — a `-é`/`-í` rule for
    // expenses would add nothing over the default and would misfire on ordinary
    // nouns ending in those letters ("carne", "taxi"). The expense verbs that
    // DO end in -aron ("me cobraron", "me descontaron") are listed explicitly in
    // KIND_PHRASES precisely so they are caught before reaching this rule.
    const list = available();
    for (let i = 0; i < list.length - 1; i += 1) {
      if (list[i].norm === 'me' && MORPHOLOGICAL_INCOME.test(list[i + 1].norm)) {
        kind = 'ingreso';
        kindSource = 'morphology';
        // We also DON'T consume the first morphological match, so "Me transfirieron..." reads naturally
        break;
      }
    }
  }

  if (kindSource === 'default') {
    // "el salario de este mes" needs no direction verb to be understood.
    if (available().some((t) => INCOME_IMPLIED.has(t.norm))) {
      kind = 'ingreso';
      kindSource = 'category-implied';
    }
  }

  // Lo que la persona dijo sobre el tipo manda. «como gasto» gana a cualquier
  // verbo; si solo nombró la categoría, esa categoría ya dice la dirección.
  if (instrucciones.tipo) {
    kind = instrucciones.tipo;
    kindSource = 'keyword';
  } else if (kindSource === 'default' && instrucciones.categoria !== null) {
    kind = instrucciones.categoria === 'ingreso' ? 'ingreso' : 'gasto';
    kindSource = 'category-implied';
  }

  // 4 — Account. Its tokens ARE consumed, unlike category keywords: once the
  // bank is a structured field on the movement, repeating it in the description
  // says the same thing twice.
  const hallada = buscarCuenta(tokens, consumed, cuentas);
  if (hallada) {
    for (let i = hallada.start; i < hallada.end; i += 1) consumed[i] = true;
  }
  let cuentaId = hallada ? hallada.id : null;
  let cuentaSource: CuentaSource = hallada ? hallada.source : 'ninguna';
  if (instrucciones.cuentaId !== null) {
    cuentaId = instrucciones.cuentaId;
    cuentaSource = 'preposicion';
  }

  // 5 — Payment method. Consumed so 'en efectivo' or 'con tarjeta' doesn't leak into description.
  const paymentMethod = detectAndConsumePaymentMethod(tokens, consumed);

  // MEGA UPGRADE 2: Time Machine (Date extraction)
  let dateOverride: string | undefined = undefined;
  // El día de hoy en Bogotá como medianoche UTC, y todas las cuentas en UTC:
  // así se resta sobre el calendario y toISOString devuelve ese mismo día. Con
  // la hora del aparato, después de las 7 p. m. «hoy» salía como mañana y
  // «ayer» como hoy.
  const today = new Date(`${bogotaDate()}T00:00:00Z`);

  const formatDate = (d: Date) => d.toISOString().slice(0, 10);

  for (let i = 0; i < tokens.length; i++) {
    if (consumed[i]) continue;
    const norm = tokens[i].norm;
    let d: Date | null = null;
    let consumedIdx: number[] = [];

    // 1. Días relativos simples
    if (norm === 'ayer' || norm === 'anoche') {
      d = new Date(today);
      d.setUTCDate(d.getUTCDate() - 1);
      consumedIdx = [i];
    } else if (norm === 'anteayer' || norm === 'antier') {
      d = new Date(today);
      d.setUTCDate(d.getUTCDate() - 2);
      consumedIdx = [i];
    } else if (norm === 'hoy') {
      d = new Date(today);
      consumedIdx = [i];
    }

    // 2. "hace X dias"
    if (
      !d &&
      norm === 'hace' &&
      i + 2 < tokens.length &&
      (tokens[i + 2].norm === 'dias' ||
        tokens[i + 2].norm === 'dia' ||
        tokens[i + 2].norm === 'dí­as')
    ) {
      const match = readNumberAt(
        tokens.map((t) => t.norm),
        i + 1,
      );
      if (match && match.value > 0) {
        d = new Date(today);
        d.setUTCDate(d.getUTCDate() - match.value);
        consumedIdx = [i, i + 1, match.next]; // match.next is the index of "dias"
      }
    }

    // 3. "el [lunes] pasado"
    if (!d && norm === 'el' && i + 2 < tokens.length && tokens[i + 2].norm === 'pasado') {
      const diaStr = tokens[i + 1].norm;
      if (diaStr in DIAS_SEMANA) {
        const targetDay = DIAS_SEMANA[diaStr as keyof typeof DIAS_SEMANA];
        d = new Date(today);
        d.setUTCDate(d.getUTCDate() - 1); // Empezamos a buscar desde ayer
        while (d.getUTCDay() !== targetDay) {
          d.setUTCDate(d.getUTCDate() - 1);
        }
        consumedIdx = [i, i + 1, i + 2];
      }
    }

    // 4. "el [numero] de [mes]"
    if (!d && norm === 'el' && i + 3 < tokens.length && tokens[i + 2].norm === 'de') {
      const match = readNumberAt(
        tokens.map((t) => t.norm),
        i + 1,
      );
      if (match && match.value >= 1 && match.value <= 31) {
        // match.next is the index of 'de', so month is match.next + 1
        const mesIdx = match.next + 1;
        if (mesIdx < tokens.length) {
          const mesStr = tokens[mesIdx].norm;
          if (mesStr in MESES_ANO) {
            const mesNum = MESES_ANO[mesStr as keyof typeof MESES_ANO];
            d = new Date(Date.UTC(today.getUTCFullYear(), mesNum, match.value));
            // Si la fecha es en el futuro, probablemente fue del año pasado
            if (d > today) d.setUTCFullYear(d.getUTCFullYear() - 1);
            consumedIdx = [i, i + 1, match.next, mesIdx];
          }
        }
      }
    }

    if (d !== null) {
      dateOverride = formatDate(d);
      for (const idx of consumedIdx) {
        consumed[idx] = true;
      }
    }
  }

  // MEGA UPGRADE 4: Implicit accounts by payment method
  if (!cuentaId) {
    if (paymentMethod === 'efectivo') {
      const efectivoAcc = cuentas.find(
        (c) =>
          c.nombre.toLowerCase().includes('efectivo') ||
          c.nombre.toLowerCase().includes('billetera'),
      );
      if (efectivoAcc) {
        cuentaId = efectivoAcc.id;
        cuentaSource = 'nombre'; // pretend it matched by name
      }
    } else if (paymentMethod === 'tarjeta_credito' || paymentMethod === 'tarjeta_debito') {
      const tarjetaAcc = cuentas.find(
        (c) =>
          c.nombre.toLowerCase().includes('tarjeta') || c.nombre.toLowerCase().includes('credito'),
      );
      if (tarjetaAcc) {
        cuentaId = tarjetaAcc.id;
        cuentaSource = 'nombre';
      }
    }
  }

  // 3 — Category. Token equality only, never substring: `ara` is inside "para",
  // `mil` inside "familia", `d1` inside "d10", `uno` inside "desayuno".
  let category: CategoriaClave = 'otros';
  let categorySource: CategorySource = 'default';
  const categoryCandidates: Map<string, { source: CategorySource; score: number }> = new Map();

  const addCategoryScore = (cat: string, source: CategorySource, score: number) => {
    const existing = categoryCandidates.get(cat);
    if (!existing || existing.score < score) {
      categoryCandidates.set(cat, { source, score });
    }
  };

  // 3a — Las categorías del usuario, por su nombre. Van PRIMERO: si nombró una
  // categoría suya, esa gana sobre la marca o la palabra genérica que pudiera
  // caer en otra cosa. Sus tokens no se consumen, igual que las keywords: para
  // una categoría "Mascotas", "mascotas" es justo lo que la fila debe decir.
  const frasesCat = frasesDeCategorias(categorias);
  const dispon = available();

  for (const frase of frasesCat) {
    const span = frase.seq.length;
    for (let i = 0; i + span <= dispon.length; i += 1) {
      if (
        frase.seq.every((s, k) => {
          const t = dispon[i + k].norm;
          return t === s || t + 's' === s || s + 's' === t || t + 'es' === s || s + 'es' === t;
        })
      ) {
        addCategoryScore(frase.id, 'usuario', 100);
      }
    }
  }

  for (let i = 0; i < dispon.length; i++) {
    const token = dispon[i];

    // Check bigrams for merchants (e.g., "cruz verde" -> "cruzverde")
    if (i < dispon.length - 1) {
      const stopWords = new Set(['en', 'el', 'la', 'de', 'del', 'a', 'los', 'las', 'un', 'una']);
      if (!stopWords.has(token.norm) && !stopWords.has(dispon[i + 1].norm)) {
        const bigram = token.norm + dispon[i + 1].norm;
        const bigramMerchant = MERCHANTS[bigram];
        if (bigramMerchant) {
          addCategoryScore(bigramMerchant, 'merchant', 85);
        }
      }
    }

    const merchant = MERCHANTS[token.norm];
    if (merchant) {
      // Wallet/Bank names like Nequi or Bancolombia map to 'transferencia' as payment methods.
      // Score them low (25) so explicit expense keywords (food, transit, etc.) win category matching.
      const score = merchant === 'transferencia' ? 25 : 80;
      addCategoryScore(merchant, 'merchant', score);
    } else if (token.norm.length > 5) {
      const similar = buscarSimilar(token.norm, Object.keys(MERCHANTS), 2);
      if (similar && Math.abs(similar.length - token.norm.length) <= 1 && similar.length > 4) {
        const target = MERCHANTS[similar];
        const score = target === 'transferencia' ? 20 : 70;
        addCategoryScore(target, 'merchant', score);
      }
    }

    const aprendida = lexico.categoriaDe(token.norm);
    if (aprendida) {
      addCategoryScore(aprendida, 'aprendida', 60);
    }

    const keyword = lookupWithStem(CATEGORY_KEYWORDS, token.norm);
    if (keyword) {
      addCategoryScore(keyword, 'keyword', 50);
    } else if (token.norm.length > 5) {
      const similar = buscarSimilar(token.norm, Object.keys(CATEGORY_KEYWORDS), 2);
      if (similar && Math.abs(similar.length - token.norm.length) <= 1 && similar.length > 4) {
        const keywordSimilar = lookupWithStem(CATEGORY_KEYWORDS, similar);
        if (keywordSimilar) {
          addCategoryScore(keywordSimilar, 'keyword', 40);
        }
      }
    }
  }

  // La categoría pedida gana a todo; las que dijo que NO, no se ofrecen.
  if (instrucciones.categoria !== null) addCategoryScore(instrucciones.categoria, 'usuario', 1000);
  for (const vetada of instrucciones.vetadas) categoryCandidates.delete(vetada);

  const sortedCandidates = Array.from(categoryCandidates.entries()).sort(
    (a, b) => b[1].score - a[1].score,
  );

  if (sortedCandidates.length > 0) {
    category = sortedCandidates[0][0];
    categorySource = sortedCandidates[0][1].source;
  }

  // Nequi y otras billeteras imprimen "pago" y "envío" en la misma plantilla.
  // Eso describe el canal, no una compra de comida u "otros": el comprobante
  // debe abrir como transferencia y dejar a la persona cambiarlo si hace falta.
  if (raw.startsWith('[OCR]') && /\b(?:comprobante|envio|transferencia|nequi|daviplata|bancolombia)\b/.test(normalizarTextoOCR(raw))) {
    category = kind === 'ingreso' ? 'ingreso' : 'transferencia';
    categorySource = 'keyword';
  }

  // El total y las cuotas pueden consumir tokens cercanos al comercio. Cuando
  // viene de un comprobante de tarjeta usamos el comercio ya aislado como
  // segunda fuente, para que “Platzi” no se pierda entre cifras y fechas.
  if (category === 'otros' && compraACuotasOCR?.comercio) {
    const categoriaComercio = normalizeWord(compraACuotasOCR.comercio)
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .map((token) => MERCHANTS[token])
      .find((valor): valor is Category => Boolean(valor));
    if (categoriaComercio) {
      category = categoriaComercio;
      categorySource = 'merchant';
      addCategoryScore(categoriaComercio, 'merchant', 80);
    }
  }

  if (categorySource === 'default' && kind === 'ingreso') {
    category = 'ingreso';
    addCategoryScore('ingreso', 'default', 10);
  } else if (categorySource === 'default' && kind === 'gasto') {
    // Zero-Shot Heuristic Fallback
    const textNorm = raw.toLowerCase();
    if (
      /\b(burger|pizza|sushi|taco|asadero|restaurante|empanada|panaderia|helado|almuerzo|comida|cena|desayuno|kfc|corrientazo)\b/.test(
        textNorm,
      )
    ) {
      category = 'comida';
      categorySource = 'keyword';
    } else if (
      /\b(uber|taxi|didi|cabify|bus|transmilenio|metro|gasolina|peaje|parqueadero|pasaje)\b/.test(
        textNorm,
      )
    ) {
      category = 'transporte';
      categorySource = 'keyword';
    } else if (
      /\b(discoteca|bar|pub|club|cine|pelicula|concierto|boleta|netflix|spotify|suscripcion)\b/.test(
        textNorm,
      )
    ) {
      category = 'ocio';
      categorySource = 'keyword';
    } else if (
      /\b(medico|pastilla|farmacia|drogueria|hospital|clinica|eps|cita|salud)\b/.test(textNorm)
    ) {
      category = 'salud';
      categorySource = 'keyword';
    } else if (
      /\b(ropa|zapato|camisa|pantalon|chaqueta|zapatilla|falda|vestido|outfit)\b/.test(textNorm)
    ) {
      category = 'compras';
      categorySource = 'keyword';
    } else if (
      /\b(mercado|supermercado|exito|carulla|jumbo|tienda|fruver|carniceria|viveres)\b/.test(
        textNorm,
      )
    ) {
      category = 'mercado';
      categorySource = 'keyword';
    } else if (/\b(luz|agua|gas|internet|celular|plan|factura|recibo|arriendo)\b/.test(textNorm)) {
      category = 'hogar';
      categorySource = 'keyword';
    }
  }
  // Una adivinanza nunca puede caer en lo que la persona descartó.
  if (instrucciones.vetadas.includes(category)) {
    category = kind === 'ingreso' && !instrucciones.vetadas.includes('ingreso') ? 'ingreso' : 'otros';
    categorySource = 'default';
  }
  // 6 — Semantic Chunker for Destinatario, Ubicacion, and Motivo
  let destinatario: string | null = null;
  let ubicacion: string | null = null;
  const tags: string[] = [];

  let currentChunk: 'motivo' | 'destinatario' | 'ubicacion' | 'ignore' = 'motivo';
  const chunks: Record<
    'motivo' | 'destinatario' | 'ubicacion' | 'ignore',
    (Token & { index: number })[]
  > = {
    motivo: [],
    destinatario: [],
    ubicacion: [],
    ignore: [],
  };

  const isOCR = raw.startsWith('[OCR]');

  const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1);

  if (!isOCR) {
    const avail = available();
    for (let i = 0; i < avail.length; i++) {
      const t = avail[i];
      const n = t.norm;
      const nextToken = i + 1 < avail.length ? avail[i + 1].norm : '';

      if (n === 'a' || n === 'hacia') {
        currentChunk = 'destinatario';
        continue;
      }
      if (n === 'para') {
        if (['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'].includes(nextToken)) {
          currentChunk = 'motivo';
        } else {
          currentChunk = 'destinatario';
        }
        continue;
      }
      if (n === 'en' || n === 'desde') {
        currentChunk = 'ubicacion';
        continue;
      }
      if (n === 'por' || n === 'concepto') {
        currentChunk = 'motivo';
        continue;
      }
      if (n === 'con') {
        currentChunk = 'motivo';
        continue;
      }

      if (
        [
          'viaje',
          'regalo',
          'emergencia',
          'salud',
          'vacaciones',
          'fiesta',
          'prestamo',
          'comida',
          'transporte',
          'suscripcion',
        ].includes(n)
      ) {
        if (!tags.includes(t.raw)) tags.push(t.raw);
      }

      chunks[currentChunk].push(t);
    }

    if (chunks.destinatario.length > 0) {
      destinatario = capitalize(chunks.destinatario.map((t) => t.raw).join(' '));
    }
    if (chunks.ubicacion.length > 0) {
      ubicacion = capitalize(chunks.ubicacion.map((t) => t.raw).join(' '));
    }
  } else {
    // OCR specific destinatario extraction
    const destinos = Array.from(raw.matchAll(/(?:para|destino|hacia|enviado(?:\s+a)?)\s*:?\s*([a-zA-ZáéíóúÁÉÍÓÚñÑ]{2,20}(?:\s+[a-zA-ZáéíóúÁÉÍÓÚñÑ]{2,20}){0,5})/gi));
    for (const destMatch of destinos) {
      if (!destMatch[1]) continue;
      const candidateDest = destMatch[1].split(/\s+(?:celular|tel[eé]fono|cuenta|valor|fecha|referencia|nuevo\s+saldo)\b/i)[0].trim();
      const lowerDest = candidateDest.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const palabrasDestino = lowerDest.split(/\s+/);
      if (!palabrasDestino.some((palabra) => ['nequi', 'bancolombia', 'daviplata', 'comprobante', 'movimiento', 'envio', 'realizado', 'exitoso', 'valor', 'fecha', 'cuenta', 'verificar', 'instante', 'envio'].includes(palabra))) {
        destinatario = candidateDest.charAt(0).toUpperCase() + candidateDest.slice(1);
        break;
      }
    }
  }

  // 6 — Description (Full conversational phrasing)
  let description = '';
  // Una categoría creada por la persona no está en CATEGORY_LABELS: su nombre
  // es el que ella le puso, no su id.
  const etiquetaCategoria = (clave: CategoriaClave): string =>
    CATEGORY_LABELS[clave as Category] ?? categorias.find((c) => c.id === clave)?.nombre ?? clave;

  if (isOCR) {
    const catLabel = CATEGORY_LABELS[category as Category] ?? (category === 'ingreso' ? 'Ingreso' : 'Transferencia');
    description = compraACuotasOCR?.comercio || limpiarOCRDescripcion(raw, catLabel, destinatario ?? undefined);
  } else {
    const GREETINGS_NOISE = new Set([
      'hola', 'como', 'estas', 'estás', 'buenas', 'buenos', 'dias', 'días', 'tardes', 'noches',
      'porfa', 'porfavor', 'por', 'favor', 'anota', 'registra', 'guarda', 'pon', 'pón', 'escribe',
      'oye', 'mira', 'saludos', 'holaa', 'holaaa'
    ]);

    const availTokens = tokens
      .map((t, i) => ({ t, i }))
      .filter(({ t, i }) => {
        if (consumed[i]) return false;
        if (chunks.ignore.some((ign) => ign.index === i)) return false;
        const n = t.norm.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (GREETINGS_NOISE.has(n)) return false;
        return true;
      });

    const words: string[] = [];
    const stopWords = new Set(['en', 'el', 'la', 'de', 'del', 'a', 'los', 'las', 'un', 'una', 'con', 'por']);
    for (let k = 0; k < availTokens.length; k++) {
      const curr = availTokens[k].t;
      if (k + 1 < availTokens.length) {
        const next = availTokens[k + 1].t;
        if (!stopWords.has(curr.norm) || !stopWords.has(next.norm)) {
          const bigram = curr.norm + next.norm;
          if (MERCHANT_DISPLAY[bigram]) {
            words.push(MERCHANT_DISPLAY[bigram]);
            k++;
            continue;
          }
        }
      }
      words.push(MERCHANT_DISPLAY[curr.norm] ?? curr.raw);
    }

    const limpia = words.join(' ').trim();
    const limpiaLower = limpia.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (limpia === '' || GREETINGS_NOISE.has(limpiaLower) || limpiaLower === 'hola como estas') {
      description = etiquetaCategoria(category);
    } else {
      description = capitalize(limpia);
    }

    description = limpiarDescripcionFinanciera(description);
    if (!description || description.trim().length === 0) {
      description = etiquetaCategoria(category);
    }
    // Quitadas las órdenes, a veces solo queda el verbo («me gasté 10 mil y
    // ponlo en comida»). Un verbo no describe nada: mejor el nombre de la categoría.
    if (
      lecturaOrdenes !== null &&
      lecturaOrdenes.indices.length > 0 &&
      /^(?:me\s+)?(?:gast[eé]|pagu[eé]|compr[eé]|cost[oó]|sal[ií]o)$/i.test(description.trim())
    ) {
      description = etiquetaCategoria(category);
    }
    // «descripción concentrado para Luna»: se respeta palabra por palabra.
    if (instrucciones.descripcion) description = instrucciones.descripcion;
  }

  const timeMatch = raw.match(/\b([01]?[0-9]|2[0-3]):([0-5][0-9])\b/);
  // En el recibo de tarjeta el comercio ya está aislado; pegarle la hora del
  // encabezado vuelve a ensuciar justo la descripción que acabamos de limpiar.
  if (timeMatch && !compraACuotasOCR && !description.includes(timeMatch[0])) {
    description += ` (${timeMatch[0]})`;
  }

  // 6 — Confidence. Drives PRESENTATION only: the confirm sheet always opens,
  // and this decides which field gets highlighted and focused.
  let confidence = 0;
  if (amount !== null) confidence += WEIGHTS.amount;
  if (kindSource === 'keyword' || kindSource === 'morphology') confidence += WEIGHTS.kindKeyword;
  else if (kindSource === 'category-implied') confidence += WEIGHTS.kindImplied;
  if (categorySource === 'usuario') confidence += WEIGHTS.userCategory;
  else if (categorySource === 'merchant') confidence += WEIGHTS.merchant;
  else if (categorySource === 'aprendida') confidence += WEIGHTS.learned;
  else if (categorySource === 'keyword') confidence += WEIGHTS.categoryKeyword;

  const ambiguousAmount = candidates.length > 1;
  if (ambiguousAmount) confidence -= WEIGHTS.ambiguityPenalty;
  confidence = Math.max(0, Math.min(1, Number(confidence.toFixed(2))));

  const confianzaGranular = calcularConfianzaGranular(
    amount,
    kindSource !== 'default',
    categorySource,
    cuentaId !== null,
    paymentMethod !== 'desconocido',
  );

  // MEGA UPGRADE 5: El Oráculo (Contextual Memory for recurring/known expenses)
  if (amount === null && description.trim().length >= MINIMO_ORACULO && transacciones.length > 0) {
    const descLower = description.toLowerCase();
    // Search newest first
    for (let i = transacciones.length - 1; i >= 0; i--) {
      const t = transacciones[i];
      if (
        mencionaEntera(t.description, descLower) ||
        mencionaEntera(descLower, t.description)
      ) {
        amount = t.amountCop;
        if (
          (category === 'otros' || categorySource === 'default') &&
          instrucciones.categoria === null &&
          !instrucciones.vetadas.includes(t.category)
        ) {
          category = t.category as CategoriaClave;
          categorySource = 'aprendida';
        }
        if (cuentaId === null) {
          cuentaId = t.cuentaId;
          cuentaSource = 'nombre';
        }
        confidence += 0.4;
        confidence = Math.max(0, Math.min(1, Number(confidence.toFixed(2))));
        break;
      }
    }
  }

  // MEGA UPGRADE 7: Auto-tagging based on description/raw context
  const rawLower = raw.toLowerCase();
  if (
    rawLower.includes('viaje') ||
    rawLower.includes('vacaciones') ||
    rawLower.includes('vuelo') ||
    rawLower.includes('hotel')
  )
    tags.push('viaje');
  if (
    rawLower.includes('cumpleaños') ||
    rawLower.includes('regalo') ||
    rawLower.includes('sorpresa')
  )
    tags.push('regalo');
  if (rawLower.includes('fiesta') || rawLower.includes('rumba') || rawLower.includes('salida'))
    tags.push('fiesta');
  if (
    rawLower.includes('multa') ||
    rawLower.includes('infraccion') ||
    rawLower.includes('intereses')
  )
    tags.push('multa');
  if (rawLower.includes('domicilio') || rawLower.includes('delivery') || rawLower.includes('rappi'))
    tags.push('domicilio');

  const suggestedCategories = [
    category,
    ...sortedCandidates.filter((c) => c[0] !== category).map((c) => c[0]),
    'otros',
    'comida',
    'transporte',
  ]
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 3);

  return {
    kind,
    amount,
    category,
    dateOverride,
    cuotasTotal: compraACuotasOCR?.cuotas ?? compraACuotasVoz?.cuotas ?? null,
    cuotaCop:
      compraACuotasOCR?.cuotaCop ??
      (compraACuotasVoz && amount !== null ? Math.round(amount / compraACuotasVoz.cuotas) : null),
    suggestedCategories,
    cuentaId,
    description,
    raw,
    confidence,
    confianzaGranular,
    // Pidió una categoría o una cuenta que no existe: la hoja se abre
    // señalándolo, nunca guarda en silencio en otro sitio.
    needsReview:
      amount === null ||
      kindSource === 'default' ||
      confidence < REVIEW_THRESHOLD ||
      instrucciones.categoriaNoEncontrada !== null ||
      instrucciones.cuentaNoEncontrada !== null,
    signals: {
      amountSource: compraACuotasOCR ? 'digits' : best ? classifyAmountSource(best) : 'none',
      kindSource,
      categorySource,
      cuentaSource,
      paymentMethod,
      recurringPattern: detectarRecurrencia(raw).patrón,
      ambiguousAmount: compraACuotasOCR || compraACuotasVoz ? false : ambiguousAmount,
      destinatario,
      ubicacion,
      tags,
    },
    instrucciones,
  };
};

/**
 * An empty movement, for filling in by hand.
 *
 * Same shape the parser returns, so the confirm sheet needs no notion of "was
 * this dictated or typed" — it opens on a blank form, with the amount field
 * focused because `amountSource: 'none'` is exactly what it means here: nothing
 * was understood, because nothing was said.
 */
export const movimientoEnBlanco = (): ParsedTransaction => ({
  kind: 'gasto',
  amount: null,
  category: 'otros',
  cuentaId: null,
  description: '',
  raw: '',
  dateOverride: undefined,
  confidence: 0,
  confianzaGranular: { monto: 0, tipo: 0, categoria: 0, cuenta: 0, metodo: 0 },
  needsReview: true,
  signals: {
    amountSource: 'none',
    kindSource: 'default',
    categorySource: 'default',
    cuentaSource: 'ninguna',
    paymentMethod: 'desconocido',
    recurringPattern: 'ninguno',
    ambiguousAmount: false,
    destinatario: null,
    ubicacion: null,
    tags: [],
  },
  suggestedCategories: ['otros', 'comida', 'transporte'],
});
