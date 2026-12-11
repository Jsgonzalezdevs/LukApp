import type { CategoriaClave, TxKind } from '../types';
import type { CategoriaPersonal } from '../categorias';
import { frasesDeCategorias } from './vocabularioUsuario';
import { normalizeNumericToken, normalizeWord } from './numerals';
import { MERCHANTS, PAYMENT_METHODS } from './vocabulary';

/**
 * LAS ÓRDENES DENTRO DE UN DICTADO.
 *
 * La gente no dicta como un formulario. Dice «me gasté 50 mil en comida para el
 * perro y porfa anótalo en la categoría de mascotas y necesito que lo coloques
 * como gasto en Nequi». En esa frase hay un movimiento y tres órdenes: la
 * categoría, el tipo y la cuenta.
 *
 * Este módulo encuentra las órdenes ANTES de que el intérprete adivine nada:
 *  - lo que la persona pidió gana sobre cualquier adivinanza (una marca, una
 *    palabra clave, lo aprendido);
 *  - las palabras de la orden salen de la descripción, para que no quede
 *    «Comida para el perro y anótalo en la categoría de mascotas»;
 *  - si pidió algo que no existe («ponlo en viajes» sin esa categoría), se dice
 *    en la confirmación en vez de caer en silencio a otra cosa.
 *
 * Solo se reconoce una orden cuando hay una señal clara: un verbo de orden
 * («anótalo», «ponlo», «sácalo de»), una palabra de clase («categoría»,
 * «cuenta») o un tipo explícito («como gasto»). Una frase corriente como «gasté
 * 20 mil en comida» no tiene orden y sigue su camino de siempre.
 *
 * Hay una copia en Kotlin (InstruccionesDictado.kt) que debe dar lo mismo; la
 * prueba de paridad lo comprueba con la salida real de este archivo.
 */

export interface InstruccionesDictadas {
  /** La categoría que la persona pidió. Gana sobre cualquier adivinanza. */
  categoria: CategoriaClave | null;
  /** La cuenta o tarjeta que pidió. */
  cuentaId: string | null;
  /** «como gasto», «registra un ingreso»… */
  tipo: TxKind | null;
  /** «descripción concentrado para Luna»: el texto tal cual lo dictó. */
  descripcion: string | null;
  /** «no en salud», «en vez de comida»: categorías que NO quiere. */
  vetadas: CategoriaClave[];
  /** Pidió una categoría que no existe: el texto que dijo, para avisarle. */
  categoriaNoEncontrada: string | null;
  /** Pidió una cuenta que no existe: el texto que dijo, para avisarle. */
  cuentaNoEncontrada: string | null;
  /** «anótalos», «todo en mercado»: la orden vale para todos los movimientos dictados. */
  paraTodos: boolean;
  /**
   * «el primero en comida y el segundo en transporte»: órdenes para OTRO
   * movimiento del dictado, por su posición (0 el primero, -1 el último). No
   * tocan el movimiento donde se dijeron.
   */
  dirigidas: OrdenDirigida[];
}

export interface OrdenDirigida {
  indice: number;
  instrucciones: InstruccionesDictadas;
}

export interface LecturaInstrucciones {
  instrucciones: InstruccionesDictadas;
  /** Los índices de token que son parte de una orden y no del movimiento. */
  indices: number[];
}

export interface CuentaNombrada {
  id: string;
  nombre: string;
}

export const instruccionesVacias = (): InstruccionesDictadas => ({
  categoria: null,
  cuentaId: null,
  tipo: null,
  descripcion: null,
  vetadas: [],
  categoriaNoEncontrada: null,
  cuentaNoEncontrada: null,
  paraTodos: false,
  dirigidas: [],
});

/** Si el dictado trajo al menos una orden. */
export const hayInstrucciones = (i: InstruccionesDictadas): boolean =>
  i.categoria !== null ||
  i.cuentaId !== null ||
  i.tipo !== null ||
  i.descripcion !== null ||
  i.vetadas.length > 0 ||
  i.categoriaNoEncontrada !== null ||
  i.cuentaNoEncontrada !== null ||
  i.dirigidas.length > 0;

// ─── Vocabulario ────────────────────────────────────────────────────────────

/**
 * Formas de un verbo en -ar que la gente usa para dar una orden: imperativo con
 * y sin pronombre («anota», «anótalo», «anótamelo»), infinitivo («anotarlo»),
 * tú («lo anotas») y subjuntivo («que lo anotes», «anótelo»).
 */
const formasAr = (raiz: string, raizSubjuntivo: string, conFormaSuelta: boolean): string[] => {
  const conPronombre = [
    'alo', 'ala', 'alos', 'alas', 'ame', 'amelo', 'amela', 'amelos', 'amelas',
    'arlo', 'arla', 'arlos', 'arlas', 'armelo',
  ].map((s) => raiz + s);
  const subjuntivo = ['elo', 'ela', 'elos', 'elas', 'emelo', 'es'].map((s) => raizSubjuntivo + s);
  const sueltas = conFormaSuelta ? [raiz + 'a', raiz + 'ar', raiz + 'as', raizSubjuntivo + 'e'] : [];
  return [...conPronombre, ...subjuntivo, ...sueltas];
};

/** «anótalo en mascotas», «ponlo en Nequi», «que lo coloques como gasto». */
const VERBOS_ORDEN = new Set<string>([
  ...formasAr('anot', 'anot', true),
  ...formasAr('apunt', 'apunt', true),
  ...formasAr('registr', 'registr', true),
  ...formasAr('guard', 'guard', true),
  ...formasAr('coloc', 'coloqu', true),
  ...formasAr('agreg', 'agregu', true),
  ...formasAr('clasific', 'clasifiqu', true),
  ...formasAr('categoriz', 'categoric', true),
  ...formasAr('carg', 'cargu', false),
  ...formasAr('dej', 'dej', false),
  ...formasAr('asign', 'asign', false),
  ...formasAr('archiv', 'archiv', false),
  ...formasAr('cambi', 'cambi', false),
  ...formasAr('sum', 'sum', false),
  ...formasAr('mand', 'mand', false),
  ...formasAr('marc', 'marqu', false),
  ...formasAr('ech', 'ech', false),
  ...formasAr('ingres', 'ingres', false),
  'incluyelo', 'incluyela', 'incluyelos', 'incluirlo', 'incluirla', 'incluyas',
  'pasalo', 'pasala', 'pasalos', 'pasalas', 'pasamelo', 'pasarlo', 'pasarla',
  'pon', 'ponlo', 'ponla', 'ponlos', 'ponlas', 'ponmelo', 'ponmela', 'ponmelos',
  'poner', 'ponerlo', 'ponerla', 'ponerlos', 'ponerlas', 'ponermelo',
  'pones', 'pongas', 'ponga', 'pongalo', 'pongala', 'pongalos', 'pongamelo',
  'metelo', 'metela', 'metelos', 'metelas', 'metemelo', 'meterlo', 'meterla',
  'metas', 'metes', 'metalo', 'metala',
]);

/** Órdenes que solo pueden apuntar a una cuenta: «sácalo de Nequi». */
const VERBOS_CUENTA = new Set<string>([
  'sacalo', 'sacala', 'sacalos', 'sacamelo', 'sacamela', 'sacarlo', 'sacarla', 'saquelo', 'saquela',
  'salga', 'salgan', 'sale', 'salio', 'salieron',
  'descuentalo', 'descuentala', 'descuentamelo', 'descuenta', 'descontalo', 'descontarlo', 'descuente',
  'debitalo', 'debitala', 'debita', 'debitarlo',
  'cobralo', 'cobrala', 'cobramelo', 'cobrarlo', 'cobrela',
  'restalo', 'restala', 'quitalo', 'quitala',
  'pagado', 'pagada', 'pagados', 'pagadas', 'pagalo', 'pagala', 'pagarlo', 'pagarla',
  'usa', 'use', 'usando', 'usalo', 'utiliza', 'utilizando',
]);

/** Verbos que abren una descripción dictada: «ponle de nombre…». */
const VERBOS_NOMBRE = new Set<string>([
  'ponle', 'ponerle', 'pongale', 'ponele', 'colocale', 'escribele', 'escribe', 'titulalo', 'nombralo',
  'llamalo', 'llamala',
]);

/** Las palabras que anuncian una descripción. */
const CLASE_DESCRIPCION = new Set<string>(['descripcion', 'titulo', 'nombre']);

const CLASE_CATEGORIA = new Set<string>(['categoria', 'categorias', 'rubro', 'seccion', 'grupo']);
const CLASE_CUENTA = new Set<string>(['cuenta', 'tarjeta', 'billetera', 'bolsillo', 'banco']);
/** «con plata de Nequi», «con lo de Bancolombia»: solo valen si nombran una cuenta. */
const PLATA_DE = new Set<string>(['plata', 'dinero', 'saldo', 'lo']);

const PREPOSICIONES = new Set<string>([
  'en', 'a', 'al', 'como', 'bajo', 'para', 'de', 'del', 'desde', 'con', 'hacia', 'por', 'sobre',
]);
const DETERMINANTES = new Set<string>(['la', 'el', 'los', 'las', 'mi', 'mis', 'un', 'una', 'tu']);

/**
 * Lo que la gente dice alrededor de una orden y que no es parte del movimiento:
 * «y porfa», «necesito que lo», «hazme el favor de».
 */
const RELLENO_ANTES = new Set<string>([
  'y', 'e', 'pero', 'porfa', 'porfavor', 'plis', 'please', 'xfa', 'favor', 'por', 'necesito', 'quiero',
  'que', 'me', 'lo', 'la', 'los', 'las', 'le', 'se', 'tambien', 'ademas', 'entonces', 'pues', 'bueno',
  'oye', 'mira', 'puedes', 'podrias', 'puede', 'podria', 'haces', 'hazme', 'haz', 'el', 'de', 'ahora',
  'igual', 'mejor', 'ayudame', 'ayudas', 'si', 'ok', 'vale', 'eso', 'esto', 'todo', 'todos', 'ambos', 'ya',
]);
const RELLENO_DESPUES = new Set<string>([
  'porfa', 'porfavor', 'plis', 'please', 'xfa', 'gracias', 'ok', 'listo', 'vale', 'si',
]);
/** Entre dos órdenes seguidas: «anótalo en mascotas Y como gasto en Nequi». */
const CONECTORES = new Set<string>([
  'y', 'e', 'pero', 'tambien', 'ademas', 'mejor', 'porfa', 'porfavor', 'plis', 'lo', 'la', 'me', 'que',
  'ponlo', 'ponla',
]);
/** Pronombres que van entre «que» y el verbo: «que LO coloques». */
const PRONOMBRES = new Set<string>(['lo', 'la', 'los', 'las', 'me', 'melo', 'mela', 'se', 'te']);

/** «todo en mercado», «anótalos en comida»: la orden es para todos. */
const PALABRAS_TODOS = new Set<string>(['todo', 'todos', 'todas', 'ambos', 'ambas']);
/** «los dos en trabajo», «las tres de Nequi». */
const CUANTOS_TODOS = new Set<string>(['dos', 'tres', 'cuatro', 'cinco']);

/** «el primero», «la segunda», «el último»: a qué movimiento va una orden. */
const ORDINALES = new Map<string, number>([
  ['primero', 0], ['primera', 0], ['primer', 0],
  ['segundo', 1], ['segunda', 1],
  ['tercero', 2], ['tercera', 2], ['tercer', 2],
  ['cuarto', 3], ['cuarta', 3],
  ['quinto', 4], ['quinta', 4],
  ['ultimo', -1], ['ultima', -1],
]);
/** Lo que puede ir tras el ordinal: «el primer GASTO en comida». */
const TRAS_ORDINAL = new Set<string>(['gasto', 'movimiento', 'uno', 'una', 'compra', 'pago', 'ingreso']);
/** Verbos sin «que» que, con un destino que existe, son orden: «va en trabajo», «es de comida». */
const VERBOS_COPULA = new Set<string>(['va', 'van', 'es', 'son', 'era', 'queda', 'quedan', 'entra', 'iria']);

/**
 * Sin verbo de orden, «en comida» solo se toma como orden al final de la
 * frase y por su nombre de categoría: «en casa» es un lugar casi siempre.
 */
const NO_SUELTAS = new Set<string>(['casa', 'estudio', 'otro', 'otros', 'varios', 'ingreso', 'transferencia', 'ahorro']);

/** Palabras que no dicen qué se compró: si solo hay esto, «en comida» ES la descripción. */
const SIN_CONTENIDO = new Set<string>([
  'gaste', 'gastamos', 'gasto', 'gastaste', 'pague', 'pagamos', 'compre', 'compramos', 'costo', 'salio',
  'meti', 'invert', 'inverti', 'hoy', 'ayer', 'anoche', 'antier', 'anteayer', 'manana', 'pesos', 'peso',
  'lucas', 'luca', 'barras', 'cop', 'plata', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes',
  'sabado', 'domingo', 'semana', 'pasada', 'pasado', 'mes', 'unos', 'unas', 'algo', 'como',
]);

/** Lo que puede seguir a una orden sin verbo para darla por terminada. */
const CIERRES = new Set<string>([
  'y', 'e', 'pero', 'porfa', 'porfavor', 'plis', 'please', 'xfa', 'gracias', 'no', 'ni', 'que',
  'mejor', 'ok', 'listo', 'vale',
]);
/** Tras estas, la frase sigue con una cuenta («…en trabajo DE Nequi») o con «por favor». */
const ANTES_DE_CUENTA = new Set<string>(['de', 'del', 'con', 'desde', 'por', 'en', 'a']);

// Map y no objeto: «el constructor» no debe encontrar `Object.prototype.constructor`.
const PALABRAS_TIPO = new Map<string, TxKind>([
  ['gasto', 'gasto'],
  ['gastos', 'gasto'],
  ['egreso', 'gasto'],
  ['egresos', 'gasto'],
  ['ingreso', 'ingreso'],
  ['ingresos', 'ingreso'],
]);
const ANTES_DE_TIPO = new Set<string>(['como', 'es', 'nuevo', 'tipo', 'un', 'una', 'otro']);

/** Lo que, dicho después de «no», es un verbo de la orden negada: «no lo pongas en salud». */
const VERBOS_NEGABLES = new Set<string>(['es', 'sea', 'va', 'vaya', 'era', 'fue', 'quiero']);

/**
 * Los nombres con que la gente llama a las categorías de fábrica. El usuario
 * puede tener las suyas; esas se buscan primero y ganan con el mismo largo.
 */
const CATEGORIAS_FABRICA: ReadonlyArray<readonly [string, CategoriaClave]> = [
  ['mercado', 'mercado'], ['supermercado', 'mercado'], ['viveres', 'mercado'],
  ['comida', 'comida'], ['alimentacion', 'comida'], ['alimentos', 'comida'], ['restaurantes', 'comida'],
  ['transporte', 'transporte'], ['movilidad', 'transporte'],
  ['servicios', 'servicios'], ['servicios publicos', 'servicios'], ['suscripciones', 'servicios'],
  ['salud', 'salud'], ['medicina', 'salud'], ['medicamentos', 'salud'],
  ['hogar', 'hogar'], ['casa', 'hogar'],
  ['entretenimiento', 'entretenimiento'], ['ocio', 'entretenimiento'], ['diversion', 'entretenimiento'],
  ['ropa', 'ropa'], ['vestuario', 'ropa'],
  ['educacion', 'educacion'], ['estudio', 'educacion'], ['estudios', 'educacion'],
  ['transferencia', 'transferencia'],
  ['ahorro', 'ahorro'],
  ['ingreso', 'ingreso'],
  ['otros', 'otros'], ['otro', 'otros'], ['varios', 'otros'],
];

// ─── Lectura ────────────────────────────────────────────────────────────────

interface Nombre {
  seq: string[];
  id: string;
}

const palabras = (texto: string): string[] => texto.split(/\s+/).map(normalizeWord).filter(Boolean);

/** El mismo largo, más largo primero, y a igual largo el orden de la lista. */
const porLargo = (nombres: Nombre[]): Nombre[] =>
  nombres
    .map((n, orden) => ({ n, orden }))
    .sort((a, b) => b.n.seq.length - a.n.seq.length || a.orden - b.orden)
    .map((x) => x.n);

/** Singular y plural se dan por iguales: «mascota» es «Mascotas». */
const mismaPalabra = (t: string, s: string): boolean =>
  t === s || t + 's' === s || s + 's' === t || t + 'es' === s || s + 'es' === t;

/**
 * Por cada token, si después de él hay una pausa escrita (coma, punto…).
 *
 * Repite el recorrido de `tokenize` pieza por pieza para que los índices
 * coincidan: una pieza puede dar dos tokens («20mil») y la pausa es del último.
 */
export const pausasDeTokens = (texto: string): boolean[] => {
  const pausas: boolean[] = [];
  for (const pieza of texto.split(/\s+/)) {
    if (!pieza) continue;
    let limpia = pieza.replace(/^[^\p{L}\p{N}$]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
    if (!limpia && pieza.includes('$')) limpia = '$';
    if (!limpia) continue;
    const cuantos = normalizeNumericToken(normalizeWord(limpia)).filter(Boolean).length;
    const final = /[,.;:!?…]$/u.test(pieza);
    for (let k = 0; k < cuantos; k += 1) pausas.push(final && k === cuantos - 1);
  }
  return pausas;
};

interface Token {
  raw: string;
  norm: string;
}

interface Contexto {
  tokens: readonly Token[];
  pausas: readonly boolean[];
  /** Tokens que son parte de una cifra: una orden nunca se los come. */
  esMonto: readonly boolean[];
  usados: boolean[];
  categorias: Nombre[];
  /** Las mismas, sin las que son sobre todo un lugar («casa»). */
  categoriasSueltas: Nombre[];
  cuentas: Nombre[];
}

type Modo = 'general' | 'cuenta';

interface Lectura {
  fin: number;
  aplicar: (i: InstruccionesDictadas) => void;
}

const dentro = (c: Contexto, k: number): boolean => k >= 0 && k < c.tokens.length;
const libre = (c: Contexto, k: number): boolean => dentro(c, k) && !c.usados[k] && !c.esMonto[k];
const norm = (c: Contexto, k: number): string => (dentro(c, k) ? c.tokens[k].norm : '');
const esCifra = (c: Contexto, k: number): boolean => dentro(c, k) && c.esMonto[k];
const hayPausa = (c: Contexto, k: number): boolean => dentro(c, k) && c.pausas[k];

/** El nombre más largo de la lista que empieza en `k`. */
const nombreEn = (c: Contexto, k: number, lista: readonly Nombre[]): { id: string; fin: number } | null => {
  for (const nombre of lista) {
    const n = nombre.seq.length;
    let calza = true;
    for (let m = 0; m < n; m += 1) {
      if (!libre(c, k + m) || !mismaPalabra(c.tokens[k + m].norm, nombre.seq[m])) {
        calza = false;
        break;
      }
      // Un nombre no cruza una pausa: «comida, Nequi» no es una categoría.
      if (m < n - 1 && hayPausa(c, k + m)) {
        calza = false;
        break;
      }
    }
    if (calza) return { id: nombre.id, fin: k + n };
  }
  return null;
};

/** Hasta tres palabras sueltas: lo que dijo cuando pidió algo que no existe. */
const textoSuelto = (c: Contexto, k: number): { texto: string; fin: number } | null => {
  const partes: string[] = [];
  let m = k;
  const cortes = new Set(['y', 'e', 'pero', 'que', 'no', 'con', 'como', 'porfa', 'porfavor', 'por']);
  while (m < c.tokens.length && partes.length < 3 && libre(c, m) && !cortes.has(c.tokens[m].norm)) {
    partes.push(c.tokens[m].raw);
    m += 1;
    if (hayPausa(c, m - 1)) break;
  }
  return partes.length > 0 ? { texto: partes.join(' '), fin: m } : null;
};

/**
 * Un banco o una billetera por su nombre. Solo eso cuenta como «cuenta que no
 * tienes»: «en efectivo» o «con tarjeta» describen el medio de pago, y avisar
 * por ellos a quien no tiene esa cuenta sería ruido en cada dictado.
 */
const esEntidadFinanciera = (t: string): boolean =>
  (MERCHANTS[t] === 'transferencia' ||
    PAYMENT_METHODS[t] === 'billetera_digital' ||
    PAYMENT_METHODS[t] === 'transferencia_bancaria') &&
  t !== 'transferencia' &&
  t !== 'transferi';

/**
 * Un destino: «en la categoría de mascotas», «a Nequi», «en la cuenta Bancolombia».
 *
 * `fuerte` dice si se puede anotar como «no encontrado» lo que no calza con
 * nada: solo cuando la orden es inequívoca (un verbo de orden o la palabra
 * «categoría»), nunca por una preposición suelta.
 */
const leerDestino = (
  c: Contexto,
  j: number,
  modo: Modo,
  fuerte: boolean,
  exigirClase: boolean,
): Lectura | null => {
  let k = j;
  let conPreposicion = false;
  if (libre(c, k) && norm(c, k) === 'dentro' && norm(c, k + 1) === 'de') {
    k += 2;
    conPreposicion = true;
  } else if (libre(c, k) && PREPOSICIONES.has(norm(c, k)) && !hayPausa(c, k)) {
    k += 1;
    conPreposicion = true;
  }
  if (libre(c, k) && DETERMINANTES.has(norm(c, k)) && !hayPausa(c, k)) k += 1;

  // «con plata de Nequi», «con lo de Bancolombia».
  if (libre(c, k) && PLATA_DE.has(norm(c, k)) && (norm(c, k + 1) === 'de' || norm(c, k + 1) === 'del') && !hayPausa(c, k)) {
    let m = k + 2;
    if (libre(c, m) && DETERMINANTES.has(norm(c, m))) m += 1;
    const cuenta = nombreEn(c, m, c.cuentas);
    if (cuenta) return { fin: cuenta.fin, aplicar: (i) => { i.cuentaId = cuenta.id; } };
    return null;
  }

  // El nombre completo primero: «Tarjeta Nu» empieza con una palabra de clase.
  // Sin palabra de clase, una categoría gana a una cuenta del mismo nombre.
  if (!exigirClase) {
    const cat = modo === 'general' ? nombreEn(c, k, c.categorias) : null;
    if (cat) return { fin: cat.fin, aplicar: (i) => { i.categoria = cat.id; } };
    const cuenta = nombreEn(c, k, c.cuentas);
    if (cuenta) return { fin: cuenta.fin, aplicar: (i) => { i.cuentaId = cuenta.id; } };
  }

  let clase: 'categoria' | 'cuenta' | null = null;
  if (libre(c, k) && CLASE_CATEGORIA.has(norm(c, k)) && modo === 'general') {
    clase = 'categoria';
  } else if (libre(c, k) && CLASE_CUENTA.has(norm(c, k))) {
    const cuentaDirecta = nombreEn(c, k, c.cuentas);
    if (cuentaDirecta) {
      return { fin: cuentaDirecta.fin, aplicar: (i) => { i.cuentaId = cuentaDirecta.id; } };
    }
    clase = 'cuenta';
  }
  if (clase === null && exigirClase) return null;
  if (clase !== null) {
    k += 1;
    if (libre(c, k) && (norm(c, k) === 'de' || norm(c, k) === 'del') && !hayPausa(c, k - 1)) k += 1;
    else if (libre(c, k) && norm(c, k) === 'llamada') k += 1;
    if (libre(c, k) && DETERMINANTES.has(norm(c, k))) k += 1;
  }

  if (clase === 'categoria') {
    const cat = nombreEn(c, k, c.categorias);
    if (cat) return { fin: cat.fin, aplicar: (i) => { i.categoria = cat.id; } };
    const suelto = textoSuelto(c, k);
    if (!suelto) return null;
    return { fin: suelto.fin, aplicar: (i) => { i.categoriaNoEncontrada = suelto.texto; } };
  }
  if (clase === 'cuenta') {
    const cuenta = nombreEn(c, k, c.cuentas);
    if (cuenta) return { fin: cuenta.fin, aplicar: (i) => { i.cuentaId = cuenta.id; } };
    // «la tarjeta de crédito» o «la cuenta del restaurante» no nombran una
    // cuenta que falte; «la cuenta de Daviplata», sí.
    if (!fuerte || !libre(c, k) || !esEntidadFinanciera(norm(c, k))) return null;
    const t = c.tokens[k].raw;
    return { fin: k + 1, aplicar: (i) => { i.cuentaNoEncontrada = t; } };
  }

  // Sin clase y sin nombre conocido.
  if (!fuerte || !conPreposicion || !libre(c, k)) return null;
  if (esEntidadFinanciera(norm(c, k))) {
    const t = c.tokens[k].raw;
    return { fin: k + 1, aplicar: (i) => { i.cuentaNoEncontrada = t; } };
  }
  if (modo === 'cuenta') return null;
  const suelto = textoSuelto(c, k);
  if (!suelto) return null;
  return { fin: suelto.fin, aplicar: (i) => { i.categoriaNoEncontrada = suelto.texto; } };
};

/** «como gasto», «un ingreso de», «es un gasto». */
const leerTipo = (c: Contexto, j: number, exigirEntrada: boolean): Lectura | null => {
  let k = j;
  let entrada = false;
  while (libre(c, k) && ANTES_DE_TIPO.has(norm(c, k)) && k - j < 2) {
    k += 1;
    entrada = true;
  }
  if (exigirEntrada && !entrada) return null;
  if (!libre(c, k)) return null;
  const tipo = PALABRAS_TIPO.get(norm(c, k));
  if (!tipo) return null;
  k += 1;
  // «un gasto DE 15 mil»: el «de» es de la cifra, no del movimiento.
  if (libre(c, k) && (norm(c, k) === 'de' || norm(c, k) === 'por') && esCifra(c, k + 1)) {
    k += 1;
  }
  return { fin: k, aplicar: (i) => { i.tipo = tipo; } };
};

/** «no en salud», «no lo pongas en comida», «en vez de transporte». */
const leerVeto = (c: Contexto, j: number): Lectura | null => {
  let k = j;
  if (libre(c, k) && norm(c, k) === 'en' && (norm(c, k + 1) === 'vez' || norm(c, k + 1) === 'lugar') && norm(c, k + 2) === 'de') {
    k += 3;
  } else if (libre(c, k) && norm(c, k) === 'no' && !hayPausa(c, k)) {
    k += 1;
    while (libre(c, k) && PRONOMBRES.has(norm(c, k))) k += 1;
    if (libre(c, k) && (VERBOS_ORDEN.has(norm(c, k)) || VERBOS_NEGABLES.has(norm(c, k)))) k += 1;
  } else {
    return null;
  }
  if (libre(c, k) && PREPOSICIONES.has(norm(c, k))) k += 1;
  if (libre(c, k) && DETERMINANTES.has(norm(c, k))) k += 1;
  if (libre(c, k) && CLASE_CATEGORIA.has(norm(c, k))) {
    k += 1;
    if (libre(c, k) && norm(c, k) === 'de') k += 1;
  }
  const cat = nombreEn(c, k, c.categorias);
  if (!cat) return null;
  return {
    fin: cat.fin,
    aplicar: (i) => {
      if (!i.vetadas.includes(cat.id)) i.vetadas.push(cat.id);
      if (i.categoria === cat.id) i.categoria = null;
    },
  };
};

/** ¿Empieza una orden en `k`? Para que una descripción dictada sepa dónde parar. */
const empiezaOrden = (c: Contexto, k: number): boolean => {
  const t = norm(c, k);
  return (
    VERBOS_ORDEN.has(t) || VERBOS_CUENTA.has(t) || VERBOS_NOMBRE.has(t) || CLASE_CATEGORIA.has(t) ||
    (t === 'como' && PALABRAS_TIPO.has(norm(c, k + 1)))
  );
};

const POR_FAVOR_FINAL = new Set(['porfa', 'porfavor', 'plis', 'please', 'xfa', 'gracias', 'favor', 'por']);

/** El texto de una descripción dictada, desde `k` hasta una pausa, una cifra u otra orden. */
const leerTextoDictado = (c: Contexto, k: number): Lectura | null => {
  const partes: number[] = [];
  let m = k;
  while (m < c.tokens.length && partes.length < 12 && libre(c, m)) {
    if (partes.length > 0 && empiezaOrden(c, m)) break;
    const t = norm(c, m);
    if (partes.length > 0 && (t === 'y' || t === 'e' || t === 'pero') && (empiezaOrden(c, m + 1) || esCifra(c, m + 1) || CONECTORES.has(norm(c, m + 1)))) break;
    partes.push(m);
    m += 1;
    if (hayPausa(c, m - 1)) break;
  }
  while (partes.length > 0 && POR_FAVOR_FINAL.has(norm(c, partes[partes.length - 1]))) partes.pop();
  if (partes.length === 0) return null;
  const texto = partes.map((p) => c.tokens[p].raw).join(' ');
  const descripcion = texto.charAt(0).toUpperCase() + texto.slice(1);
  return { fin: partes[partes.length - 1] + 1, aplicar: (i) => { i.descripcion = descripcion; } };
};

/**
 * «descripción concentrado para Luna», «ponle de nombre almuerzo con Juan»,
 * «que diga regalo de mamá».
 */
const leerDescripcion = (c: Contexto, j: number): Lectura | null => {
  let k = j;
  const t = norm(c, k);
  if (VERBOS_NOMBRE.has(t)) {
    k += 1;
    while (libre(c, k) && ['de', 'como', 'el', 'la', 'por', 'que', 'se'].includes(norm(c, k))) k += 1;
    if (libre(c, k) && CLASE_DESCRIPCION.has(norm(c, k))) k += 1;
    else if (libre(c, k) && (norm(c, k) === 'diga' || norm(c, k) === 'llame')) k += 1;
    else if (t === 'ponle' || t === 'ponerle' || t === 'pongale' || t === 'ponele' || t === 'colocale' || t === 'escribele' || t === 'escribe') return null;
  } else if (t === 'que' && (norm(c, k + 1) === 'diga' || (norm(c, k + 1) === 'se' && norm(c, k + 2) === 'llame'))) {
    k += norm(c, k + 1) === 'diga' ? 2 : 3;
  } else {
    // «con la descripción…», «y de nombre…», «título: …»
    let p = k;
    if (libre(c, p) && ['con', 'y', 'de', 'como'].includes(norm(c, p))) p += 1;
    if (libre(c, p) && (norm(c, p) === 'la' || norm(c, p) === 'el' || norm(c, p) === 'su')) p += 1;
    if (!libre(c, p) || !CLASE_DESCRIPCION.has(norm(c, p))) return null;
    // «a nombre de Juan» es un destinatario, no un título. «nombre» solo cuenta con anuncio.
    if (norm(c, p) === 'nombre' && p === k) return null;
    k = p + 1;
  }
  // «y de descripción PON cumple mamá»: el verbo tampoco es parte del texto.
  while (libre(c, k) && ['de', 'que', 'diga', 'pon', 'ponle', 'coloca', 'escribe', 'sea', 'es'].includes(norm(c, k))) {
    if (hayPausa(c, k)) break;
    k += 1;
  }
  return leerTextoDictado(c, k);
};

/** ¿Termina aquí la frase? Para las órdenes sin verbo, que solo valen al final. */
const cierraFrase = (c: Contexto, k: number): boolean =>
  k >= c.tokens.length ||
  hayPausa(c, k - 1) ||
  c.usados[k] ||
  (libre(c, k) && (CIERRES.has(norm(c, k)) || empiezaOrden(c, k) || VERBOS_CUENTA.has(norm(c, k)))) ||
  (libre(c, k) && norm(c, k) === 'por' && norm(c, k + 1) === 'favor') ||
  (libre(c, k) && ANTES_DE_CUENTA.has(norm(c, k)) && nombreEn(c, libre(c, k + 1) && DETERMINANTES.has(norm(c, k + 1)) ? k + 2 : k + 1, c.cuentas) !== null);

/**
 * ¿Dijo qué compró antes de «en…», en la misma frase? «ALMUERZO 25 mil en
 * trabajo» sí; «gasté 30 mil en comida» no: ahí «comida» es lo que compró.
 */
const hayContenidoAntes = (c: Contexto, hasta: number): boolean => {
  for (let m = hasta - 1; m >= 0; m -= 1) {
    if (hayPausa(c, m)) return false;
    if (!libre(c, m)) continue;
    const t = norm(c, m);
    if (t.length < 3 || /\d/.test(t)) continue;
    if (SIN_CONTENIDO.has(t) || RELLENO_ANTES.has(t) || PREPOSICIONES.has(t) || DETERMINANTES.has(t)) continue;
    return true;
  }
  return false;
};

/**
 * Órdenes sin verbo de orden, que solo valen si nombran algo que existe y
 * cierran la frase: «va en trabajo», «esto es de comida», «uber 15 mil en
 * transporte». Una cuenta se nombra con «va a Nequi».
 */
const leerSinVerbo = (c: Contexto, i: number): Lectura | null => {
  const t = norm(c, i);
  if (VERBOS_COPULA.has(t)) {
    let k = i + 1;
    const conPreposicion = libre(c, k) && PREPOSICIONES.has(norm(c, k));
    if (conPreposicion) k += 1;
    if (libre(c, k) && DETERMINANTES.has(norm(c, k))) k += 1;
    if (libre(c, k) && CLASE_CATEGORIA.has(norm(c, k))) {
      k += 1;
      if (libre(c, k) && norm(c, k) === 'de') k += 1;
    }
    const cat = nombreEn(c, k, c.categoriasSueltas);
    if (cat && cierraFrase(c, cat.fin)) return { fin: cat.fin, aplicar: (x) => { x.categoria = cat.id; } };
    const cuenta = conPreposicion ? nombreEn(c, k, c.cuentas) : null;
    if (cuenta && cierraFrase(c, cuenta.fin)) return { fin: cuenta.fin, aplicar: (x) => { x.cuentaId = cuenta.id; } };
    return null;
  }
  if ((t === 'en' || t === 'a') && !hayPausa(c, i)) {
    const cat = nombreEn(c, i + 1, c.categoriasSueltas);
    if (cat && cierraFrase(c, cat.fin) && hayContenidoAntes(c, i)) {
      return { fin: cat.fin, aplicar: (x) => { x.categoria = cat.id; } };
    }
  }
  return null;
};

/** Cualquier pieza de una orden que pueda seguir a otra. */
const leerPieza = (c: Contexto, k: number, modo: Modo, fuerte: boolean): Lectura | null =>
  leerDescripcion(c, k) ??
  leerTipo(c, k, false) ??
  leerVeto(c, k) ??
  leerDestino(c, k, modo, fuerte, false);

/**
 * Lee las órdenes del dictado. No toca los tokens: devuelve qué índices son
 * parte de una orden para que el intérprete los saque del movimiento.
 */
export const leerInstrucciones = (
  tokens: readonly Token[],
  texto: string,
  cuentas: readonly CuentaNombrada[],
  categorias: readonly CategoriaPersonal[],
  esMonto: readonly boolean[],
): LecturaInstrucciones => {
  const pausasLeidas = pausasDeTokens(texto);
  const pausas = tokens.map((_, k) => pausasLeidas[k] ?? false);

  const nombresCuenta: Nombre[] = [];
  for (const cuenta of cuentas) {
    const seq = palabras(cuenta.nombre);
    if (seq.length === 0) continue;
    nombresCuenta.push({ seq, id: cuenta.id });
    // «Tarjeta Nu» también es «la Nu»; «Cuenta de ahorros Davivienda», «Davivienda».
    if (seq.length > 1 && CLASE_CUENTA.has(seq[0])) {
      const resto = seq[1] === 'de' ? seq.slice(2) : seq.slice(1);
      if (resto.length > 0) nombresCuenta.push({ seq: resto, id: cuenta.id });
    }
  }
  const nombresCategoria: Nombre[] = [
    ...frasesDeCategorias(categorias).map((f) => ({ seq: f.seq, id: f.id })),
    ...CATEGORIAS_FABRICA.map(([nombre, id]) => ({ seq: palabras(nombre), id })),
  ];

  const c: Contexto = {
    tokens,
    pausas,
    esMonto,
    usados: tokens.map(() => false),
    categorias: porLargo(nombresCategoria),
    categoriasSueltas: porLargo(nombresCategoria.filter((n) => !(n.seq.length === 1 && NO_SUELTAS.has(n.seq[0])))),
    cuentas: porLargo(nombresCuenta),
  };
  const instrucciones = instruccionesVacias();

  const marcar = (desde: number, hasta: number) => {
    for (let m = desde; m < hasta; m += 1) c.usados[m] = true;
  };

  /** Hacia atrás: «y porfa», «necesito que lo». Nunca cruza una pausa. */
  const rellenoAntes = (inicio: number): number => {
    let s = inicio;
    while (s > 0 && libre(c, s - 1) && !hayPausa(c, s - 1) && RELLENO_ANTES.has(norm(c, s - 1))) s -= 1;
    return s;
  };
  /** Hacia adelante: «…por favor», «…gracias». */
  const rellenoDespues = (fin: number): number => {
    let e = fin;
    while (e < tokens.length && !hayPausa(c, e - 1) && libre(c, e)) {
      const t = norm(c, e);
      if (RELLENO_DESPUES.has(t)) e += 1;
      else if (t === 'por' && norm(c, e + 1) === 'favor') e += 2;
      else break;
    }
    return e;
  };

  /** Después de una pieza, otras unidas por «y», «pero», «mejor»… */
  const continuar = (
    desde: number,
    modo: Modo,
    fuertePrimera: boolean,
    destino: InstruccionesDictadas = instrucciones,
  ): number => {
    let fin = desde;
    // Solo la pieza pegada al verbo puede anotarse como «no encontrada»: más
    // allá, «y en la noche fui al cine» no es parte de la orden.
    let fuerte = fuertePrimera;
    for (;;) {
      let k = fin;
      while (libre(c, k) && CONECTORES.has(norm(c, k))) k += 1;
      // «ponlo en comida, no, en transporte»: el «no» suelto corrige la orden anterior.
      let corrige = false;
      if (libre(c, k) && norm(c, k) === 'no' && hayPausa(c, k)) {
        k += 1;
        corrige = true;
        while (libre(c, k) && CONECTORES.has(norm(c, k))) k += 1;
      }
      const anterior = destino.categoria;
      const pieza = leerPieza(c, k, modo, fuerte && !corrige);
      if (!pieza) return fin;
      pieza.aplicar(destino);
      if (corrige && anterior !== null && destino.categoria !== anterior && !destino.vetadas.includes(anterior)) {
        destino.vetadas.push(anterior);
      }
      marcar(fin, pieza.fin);
      fin = pieza.fin;
      fuerte = false;
    }
  };

  const tocaATodos = (desde: number, hasta: number) => {
    for (let m = desde; m < hasta; m += 1) {
      const t = norm(c, m);
      if (PALABRAS_TODOS.has(t) || (CUANTOS_TODOS.has(t) && (norm(c, m - 1) === 'los' || norm(c, m - 1) === 'las'))) {
        instrucciones.paraTodos = true;
      }
      if ((VERBOS_ORDEN.has(t) || VERBOS_CUENTA.has(t)) && /(?:los|las)$/.test(t)) instrucciones.paraTodos = true;
    }
  };

  for (let i = 0; i < tokens.length; i += 1) {
    if (!libre(c, i)) continue;
    const t = norm(c, i);
    let inicio = i;
    let fin = -1;

    const ordinal = (t === 'el' || t === 'la') && !hayPausa(c, i) ? ORDINALES.get(norm(c, i + 1)) : undefined;
    const descripcion = ordinal === undefined ? leerDescripcion(c, i) : null;
    if (ordinal !== undefined) {
      // «el primero en comida», «la segunda sácala de Nequi», «el último va en trabajo».
      let k = i + 2;
      if (libre(c, k) && TRAS_ORDINAL.has(norm(c, k))) k += 1;
      while (libre(c, k) && PRONOMBRES.has(norm(c, k))) k += 1;
      let modo: Modo = 'general';
      let conVerbo = false;
      if (libre(c, k) && (VERBOS_ORDEN.has(norm(c, k)) || VERBOS_COPULA.has(norm(c, k)))) {
        conVerbo = VERBOS_ORDEN.has(norm(c, k));
        k += 1;
      } else if (libre(c, k) && VERBOS_CUENTA.has(norm(c, k))) {
        modo = 'cuenta';
        conVerbo = true;
        k += 1;
      }
      // «el último en viajes» es una orden aunque Viajes no exista, si va
      // después de los movimientos (o sola, en su propia parte). «El primero
      // DE diciembre» es una fecha y «el primero en llegar se llevó 20 mil»
      // cuenta algo antes de la cifra: ninguna de las dos es orden.
      const cifraAntes = esMonto.slice(0, i).some(Boolean);
      const sinCifras = !esMonto.some(Boolean);
      const anunciaDestino = ['en', 'a', 'al', 'como'].includes(norm(c, k)) && (cifraAntes || sinCifras);
      const sub = instruccionesVacias();
      fin = continuar(k, modo, conVerbo || anunciaDestino, sub);
      if (fin === k || !hayInstrucciones(sub)) continue;
      marcar(i, fin);
      instrucciones.dirigidas.push({ indice: ordinal, instrucciones: sub });
    } else if (descripcion) {
      descripcion.aplicar(instrucciones);
      fin = descripcion.fin;
      marcar(i, fin);
    } else if (
      (t === 'los' || t === 'las') &&
      CUANTOS_TODOS.has(norm(c, i + 1)) &&
      !hayPausa(c, i + 1) &&
      (PREPOSICIONES.has(norm(c, i + 2)) || VERBOS_ORDEN.has(norm(c, i + 2)) || VERBOS_CUENTA.has(norm(c, i + 2)))
    ) {
      // «los dos en trabajo», «las tres sácalas de Nequi».
      let k = i + 2;
      let modo: Modo = 'general';
      if (VERBOS_ORDEN.has(norm(c, k))) k += 1;
      else if (VERBOS_CUENTA.has(norm(c, k))) {
        modo = 'cuenta';
        k += 1;
      }
      fin = continuar(k, modo, false);
      if (fin === k) continue;
      marcar(i, fin);
      instrucciones.paraTodos = true;
    } else if (VERBOS_ORDEN.has(t) || (PALABRAS_TODOS.has(t) && PREPOSICIONES.has(norm(c, i + 1)))) {
      // Un verbo de orden siempre sale de la descripción, aunque no traiga destino.
      marcar(i, i + 1);
      fin = continuar(i + 1, 'general', VERBOS_ORDEN.has(t));
      // «todo» suelto sin destino no era una orden.
      if (fin === i + 1 && PALABRAS_TODOS.has(t)) {
        c.usados[i] = false;
        continue;
      }
    } else if (
      (t === 'quede' || t === 'vaya' || t === 'quedar' || t === 'vayan' || t === 'queden') &&
      i > 0 &&
      norm(c, i - 1) === 'que'
    ) {
      // «que quede en comida», «que vaya en mascotas». Sin el «que» delante,
      // «me quedé en la casa» no es ninguna orden.
      const pieza = leerDestino(c, i + 1, 'general', true, false);
      if (!pieza) continue;
      pieza.aplicar(instrucciones);
      marcar(i, pieza.fin);
      fin = continuar(pieza.fin, 'general', false);
    } else if (VERBOS_CUENTA.has(t) || (t === 'pague' && i > 0 && PRONOMBRES.has(norm(c, i - 1)))) {
      // «sácalo de Nequi» solo es orden si de verdad nombra una cuenta.
      const pieza = leerDestino(c, i + 1, 'cuenta', true, false);
      if (!pieza) continue;
      pieza.aplicar(instrucciones);
      marcar(i, pieza.fin);
      fin = continuar(pieza.fin, 'general', false);
    } else {
      // Sin verbo: solo las señales inequívocas.
      const veto = leerVeto(c, i);
      const pieza =
        leerTipo(c, i, true) ??
        veto ??
        leerDestino(c, i, 'general', false, true) ??
        leerSinVerbo(c, i);
      if (!pieza) continue;
      pieza.aplicar(instrucciones);
      marcar(i, pieza.fin);
      // «uber, transporte no comida»: la categoría dicha sola justo antes del «no».
      if (veto && pieza === veto) {
        for (const nombre of c.categoriasSueltas) {
          const desde = i - nombre.seq.length;
          if (desde < 0 || hayPausa(c, i - 1) || (desde > 0 && !hayPausa(c, desde - 1))) continue;
          if (nombreEn(c, desde, [nombre])?.fin !== i) continue;
          if (instrucciones.vetadas.includes(nombre.id)) continue;
          instrucciones.categoria = nombre.id;
          marcar(desde, i);
          inicio = desde;
          break;
        }
      }
      fin = continuar(pieza.fin, 'general', false);
    }

    inicio = rellenoAntes(inicio);
    const finConCortesia = rellenoDespues(fin);
    marcar(inicio, finConCortesia);
    tocaATodos(inicio, finConCortesia);
    i = finConCortesia - 1;
  }

  // La categoría pedida nunca puede ser a la vez una vetada.
  if (instrucciones.categoria !== null && instrucciones.vetadas.includes(instrucciones.categoria)) {
    instrucciones.vetadas = instrucciones.vetadas.filter((v) => v !== instrucciones.categoria);
  }

  const indices: number[] = [];
  c.usados.forEach((u, k) => {
    if (u) indices.push(k);
  });
  return { instrucciones, indices };
};

/**
 * Junta las órdenes de un movimiento con las que heredó de otra parte del
 * dictado («…y anótalos en mercado»). Lo dicho en el propio movimiento gana.
 */
export const combinarInstrucciones = (
  propias: InstruccionesDictadas,
  heredadas: InstruccionesDictadas | null | undefined,
): InstruccionesDictadas => {
  if (!heredadas) return propias;
  // Una orden propia pero general («todo en trabajo») cede ante una que viene
  // dirigida a este movimiento («…el segundo en transporte»).
  const ceden = propias.paraTodos && !heredadas.paraTodos;
  const a = ceden ? heredadas : propias;
  const b = ceden ? propias : heredadas;
  return {
    categoria: a.categoria ?? b.categoria,
    cuentaId: a.cuentaId ?? b.cuentaId,
    tipo: a.tipo ?? b.tipo,
    descripcion: propias.descripcion,
    vetadas: [...a.vetadas, ...b.vetadas.filter((v) => !a.vetadas.includes(v))],
    categoriaNoEncontrada: a.categoriaNoEncontrada ?? (a.categoria ? null : b.categoriaNoEncontrada),
    cuentaNoEncontrada: a.cuentaNoEncontrada ?? (a.cuentaId ? null : b.cuentaNoEncontrada),
    paraTodos: propias.paraTodos || heredadas.paraTodos,
    dirigidas: propias.dirigidas,
  };
};

// ─── Lo que la confirmación le cuenta a la persona ──────────────────────────

export interface LineaIndicacion {
  /** `hecho`: se siguió la orden. `aviso`: pidió algo que no se pudo cumplir. */
  tipo: 'hecho' | 'aviso';
  texto: string;
}

/**
 * Las órdenes que se siguieron, en palabras, para la hoja de confirmación.
 *
 * Se calcula con lo que hay EN PANTALLA: si la persona cambia la categoría que
 * había pedido, «Categoría Mascotas, como pediste» ya no es verdad y deja de
 * mostrarse. Los avisos sí se quedan: siguen siendo ciertos.
 */
export const resumirInstrucciones = (
  instrucciones: InstruccionesDictadas | undefined,
  actual: { kind: TxKind; category: CategoriaClave; cuentaId: string | null; description: string },
  nombreCategoria: (clave: CategoriaClave) => string,
  nombreCuenta: (id: string) => string | null,
  /** `lista`: varios movimientos a la vez, donde no hay selector para corregir. */
  donde: 'hoja' | 'lista' = 'hoja',
): LineaIndicacion[] => {
  if (!instrucciones) return [];
  const lineas: LineaIndicacion[] = [];
  if (instrucciones.categoria !== null && actual.category === instrucciones.categoria) {
    lineas.push({ tipo: 'hecho', texto: `Categoría ${nombreCategoria(instrucciones.categoria)}, como pediste` });
  }
  const vetadas = instrucciones.vetadas.filter((v) => v !== actual.category);
  if (vetadas.length > 0) {
    lineas.push({ tipo: 'hecho', texto: `No quedó en ${vetadas.map(nombreCategoria).join(' ni en ')}` });
  }
  if (instrucciones.cuentaId !== null && actual.cuentaId === instrucciones.cuentaId) {
    const nombre = nombreCuenta(instrucciones.cuentaId);
    if (nombre) lineas.push({ tipo: 'hecho', texto: `Cuenta ${nombre}, como pediste` });
  }
  if (instrucciones.tipo !== null && actual.kind === instrucciones.tipo) {
    lineas.push({ tipo: 'hecho', texto: `Anotado como ${instrucciones.tipo}` });
  }
  if (instrucciones.descripcion !== null && actual.description === instrucciones.descripcion) {
    lineas.push({ tipo: 'hecho', texto: 'Descripción tal como la dictaste' });
  }
  // En la lista la fila ya muestra categoría y cuenta: basta con una línea corta.
  if (donde === 'lista' && lineas.length > 0) {
    const partes: string[] = [];
    if (instrucciones.categoria !== null && actual.category === instrucciones.categoria) partes.push('categoría');
    if (vetadas.length > 0) partes.push(`no en ${vetadas.map(nombreCategoria).join(' ni en ')}`);
    if (instrucciones.cuentaId !== null && actual.cuentaId === instrucciones.cuentaId && nombreCuenta(instrucciones.cuentaId)) {
      partes.push('cuenta');
    }
    if (instrucciones.tipo !== null && actual.kind === instrucciones.tipo) partes.push(`como ${instrucciones.tipo}`);
    if (instrucciones.descripcion !== null && actual.description === instrucciones.descripcion) partes.push('descripción');
    const unidas = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes[0];
    lineas.splice(0, lineas.length, { tipo: 'hecho', texto: `Como pediste: ${unidas}` });
  }
  if (instrucciones.categoriaNoEncontrada !== null) {
    lineas.push({
      tipo: 'aviso',
      texto:
        donde === 'hoja'
          ? `No tienes una categoría «${instrucciones.categoriaNoEncontrada}». Elige otra abajo o créala en Ajustes.`
          : `No tienes una categoría «${instrucciones.categoriaNoEncontrada}»: quedó en ${nombreCategoria(actual.category)}.`,
    });
  }
  if (instrucciones.cuentaNoEncontrada !== null) {
    lineas.push({
      tipo: 'aviso',
      texto:
        donde === 'hoja'
          ? `No encontré la cuenta «${instrucciones.cuentaNoEncontrada}». Elige una abajo si quieres que se mueva un saldo.`
          : `No encontré la cuenta «${instrucciones.cuentaNoEncontrada}»: no se moverá ningún saldo.`,
    });
  }
  return lineas;
};
