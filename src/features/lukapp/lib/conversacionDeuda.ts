import { normalizarNombre } from './contactos';
import type { Cajita } from '../data/modelos';

type CampoDeuda = 'deuda' | 'ahorros' | 'reserva';
export interface CompromisoDeuda {
  /** «la air fryer para tus papás»: ya en segunda persona, lista para la respuesta. */
  descripcion: string;
  monto: number;
}
export interface ConversacionDeuda {
  deuda?: number;
  ahorros?: number;
  /** Lo que se guarda en total: lo de los gastos más los compromisos. */
  reserva?: number;
  pendiente?: CampoDeuda;
  ultimoCampo?: CampoDeuda;
  ingresosInciertos?: boolean;
  /** Compras que la persona quiere hacer con ese dinero; se suman a lo que guarda. */
  compromisos?: CompromisoDeuda[];
  /** Lo que el asesor propuso guardar a partir de los gastos registrados; un «sí» lo acepta. */
  reservaSugerida?: number;
  /** Las tarjetas y deudas registradas que forman la deuda, para aconsejar por cuál empezar. */
  deudaIds?: string[];
  /** Parte del dinero aún no ha llegado (la prima): el consejo final lo recuerda. */
  dineroPorLlegar?: boolean;
}

export interface OpcionesDeuda {
  /** Gasto promedio de los últimos meses registrados: la base para proponer cuánto guardar. */
  gastoMensualCop?: number;
}

export interface RespuestaDeuda {
  estado?: ConversacionDeuda;
  respuesta: string | null;
  /** Atajos que tienen sentido en este paso de la conversación. */
  sugerencias?: string[];
  /**
   * El mensaje no respondió la pregunta pendiente («¿eres una IA?»). Con IA
   * disponible lo contesta el modelo y la consulta sigue esperando el dato.
   */
  noEntendio?: true;
}

const PREGUNTAS: Record<'deuda' | 'ahorros', string> = {
  deuda: '¿Cuánto debes en total? Dime el saldo pendiente, no la cuota del mes.',
  ahorros: '¿Con cuánto dinero cuentas para esto? Suma tus ahorros y, si quieres usarla, la prima o el pago que te llega.',
};

const NO_ENTENDI: Record<CampoDeuda, string> = {
  deuda: 'Perdona, no alcancé a entender cuánto debes. Puedes decirme algo como «900 mil».',
  ahorros: 'Perdona, no alcancé a entender con cuánto dinero cuentas. Puedes decirme algo como «2 millones» o «600 mil en ahorros y 1,4 millones de prima».',
  reserva: 'Perdona, no alcancé a entender cuánto quieres guardar. Puedes decirme algo como «500 mil», o «no sé» y lo calculamos juntos.',
};

const RE_SALIDA = /^(cancelar|salir|otro tema|terminar|terminar consulta|gracias|muchas gracias|listo gracias|dime mi resumen|resumen|dime mi saldo|cuanto he gastado)[?.!]*$/;
const RE_PIDE_AYUDA = /\b(no se|ni idea|no tengo idea|no estoy segur[oa]|no sabria|ayudame|tu dime|dime tu|que me recomiendas|cuanto deberia|cuanto me recomiendas|calculalo|calcula tu)\b/;
const RE_SEGUIR = /^(seguir|sigamos|continuar|continuemos|volvamos|retomemos|seguir con (?:mi|la) consulta|sigamos con (?:mi|la) consulta)$/;
const RE_ACEPTA = /^(si|dale|ok|okay|listo|de una|claro|me parece|perfecto|esta bien|bueno|va|hagale|si gracias|si porfa|si por favor|si dale)$/;
const RE_COMPRA = /\b(comprar\w*|compra|regal\w*|cuesta|cuestan|costando|cuestando|sale en|precio)\b/;
const RE_OBJETO_COMPRA = /\b(?:comprar\w*|regalar\w*)\s+(?:(?:a|para) (?:mis?|tus?|sus?) \w+\s+)?(un|una|unos|unas|el|la|los|las)\s+([a-z0-9]+(?:\s+(?!(?:para|que|de|del|por|en|y|como|a|al)\b)[a-z0-9]+)?)/;
const ARTICULO: Record<string, string> = { un: 'el', una: 'la', unos: 'los', unas: 'las', el: 'el', la: 'la', los: 'los', las: 'las' };
const PARA_QUIEN: readonly [RegExp, string][] = [
  [/\bmis (papas|padres)\b/, 'tus papás'], [/\bmi mama\b/, 'tu mamá'], [/\bmi papa\b/, 'tu papá'],
  [/\bmi novia\b/, 'tu novia'], [/\bmi novio\b/, 'tu novio'], [/\bmis hijos\b/, 'tus hijos'],
  [/\bmi hija\b/, 'tu hija'], [/\bmi hijo\b/, 'tu hijo'], [/\bmi (esposa|esposo|pareja)\b/, 'tu pareja'],
  [/\bmis abuel[oa]s\b/, 'tus abuelos'], [/\bmi familia\b/, 'tu familia'],
];

// «millones» va antes que «mil»: si no, «2 millones» se leería como «2 mil».
const MONTO_SUELTO = String.raw`\$?\s*\d+(?:[.,]\d+)*(?:\s*(?:millones|millon|mil)\b)?`;
// El sueldo queda fuera a propósito: sostiene los gastos del mes, no es dinero libre para abonar.
const FUENTE_DINERO = String.raw`(ahorros?|ahorrados?|prima|cesantias|liquidacion|bonificacion|bono)`;
const RE_MONTO_Y_FUENTE = new RegExp(`(${MONTO_SUELTO})\\s*(?:pesos|cop)?\\s*(?:en|de)?\\s*(?:mis |mi |los |las |la |el )?${FUENTE_DINERO}\\b`, 'g');
const RE_FUENTE_Y_MONTO = new RegExp(`\\b${FUENTE_DINERO}\\s*(?:es|son|de|:)\\s*(${MONTO_SUELTO})(?:\\s*(?:pesos|cop))?`, 'g');
const NOMBRE_FUENTE: Record<string, string> = {
  ahorro: 'ahorros', ahorros: 'ahorros', ahorrado: 'ahorros', ahorrados: 'ahorros',
  cesantias: 'cesantías', liquidacion: 'liquidación', bonificacion: 'bonificación',
};

/**
 * El dinero disponible suele llegar en una frase con varias fuentes («tengo
 * 600 mil en ahorros y espero 1,4 millones de prima»). Solo cuentan los montos
 * pegados a una palabra de dinero propio: así una cuota, una fecha o un interés
 * en la misma frase no se cuelan en la suma.
 */
export function leerDineroDisponible(textoNormalizado: string): { monto: number; fuente: string }[] {
  const encontrados: { inicio: number; fin: number; monto: number; fuente: string }[] = [];
  const agregar = (inicio: number, fin: number, cifra: string, palabra: string) => {
    if (encontrados.some((e) => inicio < e.fin && fin > e.inicio)) return;
    const monto = leerMontoConversacion(cifra.trim());
    if (monto !== null) encontrados.push({ inicio, fin, monto, fuente: NOMBRE_FUENTE[palabra] ?? palabra });
  };
  for (const m of textoNormalizado.matchAll(RE_MONTO_Y_FUENTE)) agregar(m.index, m.index + m[0].length, m[1], m[2]);
  for (const m of textoNormalizado.matchAll(RE_FUENTE_Y_MONTO)) agregar(m.index, m.index + m[0].length, m[2], m[1]);
  return encontrados.sort((a, b) => a.inicio - b.inicio).map(({ monto, fuente }) => ({ monto, fuente }));
}

const cop = (valor: number) => `$${valor.toLocaleString('es-CO')}`;

type DeudaRegistrada = { cajita: Cajita; saldo: number };

/** Tarjetas y deudas activas con saldo pendiente: lo que la persona ya le contó a LukApp que debe. */
export function deudasRegistradas(cajitas: readonly Cajita[], balances: Record<string, number>): DeudaRegistrada[] {
  return cajitas
    .filter((c) => c.archivedAt === null && (c.tipo === 'tarjeta' || c.tipo === 'deuda'))
    .map((cajita) => ({ cajita, saldo: balances[cajita.id] }))
    .filter((d) => Number.isFinite(d.saldo) && d.saldo > 0);
}

const listarDeudas = (deudas: readonly DeudaRegistrada[]) =>
  deudas.map((d) => `«${d.cajita.nombre}» ${cop(d.saldo)}`).join(', ');

function preguntaDeuda(registradas: readonly DeudaRegistrada[]): string {
  if (registradas.length === 0) return PREGUNTAS.deuda;
  const total = registradas.reduce((suma, d) => suma + d.saldo, 0);
  const variasConTarjeta = registradas.length > 1 && registradas.some((d) => d.cajita.tipo === 'tarjeta');
  return `En LukApp tienes registrado: ${listarDeudas(registradas)}${registradas.length > 1 ? `; en total **${cop(total)}**` : ''}. ` +
    `Responde «sí» para usar ${registradas.length > 1 ? 'ese total' : 'ese saldo'}${variasConTarjeta ? ', «mis tarjetas» para solo las tarjetas' : ''} o dime el saldo de la deuda que quieres analizar.`;
}

type EleccionDeuda =
  | { elegidas: DeudaRegistrada[]; descripcion: string }
  | { ambiguas: DeudaRegistrada[] }
  | { sinRegistro: 'tarjeta' | 'deuda' }
  | null;

// Volver a pedir un número que la app ya tiene es lo que hace sentir que el
// asesor «no sabe de mí». Solo se usa cuando la persona señala esas deudas
// (por nombre, «mis tarjetas», «todas mis deudas» o un «sí» a la lista que se
// le mostró) y nunca si escribió una cifra: esa cifra manda.
function elegirDeudasRegistradas(norm: string, registradas: readonly DeudaRegistrada[], esperandoDeuda: boolean): EleccionDeuda {
  if (/\d/.test(norm)) return null;
  const porNombre = registradas.filter((d) => {
    const nombre = normalizarNombre(d.cajita.nombre);
    return nombre.length > 0 && (` ${norm} `).includes(` ${nombre} `);
  });
  if (porNombre.length > 0) {
    return { elegidas: porNombre, descripcion: porNombre.length === 1 ? `«${porNombre[0].cajita.nombre}»` : 'las deudas que nombraste' };
  }
  const tarjetas = registradas.filter((d) => d.cajita.tipo === 'tarjeta');
  const todas = /\b(todas mis deudas|todas las deudas|mis deudas|todo lo que debo)\b/.test(norm) ||
    (esperandoDeuda && /^(si|dale|ok|listo|de una|claro|todas|todas ellas|usa ese total|usa ese|ese total|ese|esas)$/.test(norm));
  if (todas) {
    return registradas.length > 0 ? { elegidas: [...registradas], descripcion: 'tus deudas y tarjetas registradas' } : { sinRegistro: 'deuda' };
  }
  if (/\btarjetas\b/.test(norm) || (/\btarjeta\b/.test(norm) && tarjetas.length === 1)) {
    if (tarjetas.length === 0) return { sinRegistro: 'tarjeta' };
    return { elegidas: tarjetas, descripcion: tarjetas.length === 1 ? `tu tarjeta «${tarjetas[0].cajita.nombre}»` : 'tus tarjetas de crédito' };
  }
  if (/\btarjeta\b/.test(norm)) return tarjetas.length > 1 ? { ambiguas: tarjetas } : { sinRegistro: 'tarjeta' };
  return null;
}

const normalizarImportes = (texto: string) => texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// Aceptar únicamente un monto completo evita confundir fechas, porcentajes o
// varios valores con la respuesta a la pregunta pendiente.
export function leerMontoConversacion(texto: string): number | null {
  const coincidencia = normalizarImportes(texto).match(/^\$?\s*(\d+(?:[.,]\d+)*)\s*(mil|millon|millones)?\s*(?:pesos|cop)?$/);
  if (!coincidencia) return null;
  const cifra = coincidencia[1];
  const agrupado = /^\d{1,3}(?:[.,]\d{3})+$/.test(cifra);
  const numero = Number(agrupado ? cifra.replace(/[.,]/g, '') : cifra.replace(',', '.'));
  const factor = coincidencia[2] === 'mil' ? 1000 : coincidencia[2] ? 1000000 : 1;
  const monto = numero * factor;
  return Number.isSafeInteger(monto) && monto >= 0 ? monto : null;
}

/**
 * «Me encantaría comprar una air fryer para mis papás, cuesta como 300000»:
 * una compra que la persona quiere hacer con ese dinero. Solo cuenta si la
 * frase habla de comprar o de un precio y trae un único monto; con dos montos
 * no se sabe cuál es el precio y es mejor no adivinar.
 */
export function leerCompromiso(texto: string): CompromisoDeuda | null {
  const norm = normalizarNombre(texto);
  if (!RE_COMPRA.test(norm)) return null;
  const montos = [...normalizarImportes(texto).matchAll(new RegExp(MONTO_SUELTO, 'g'))]
    .map((m) => leerMontoConversacion(m[0].trim()))
    .filter((m): m is number => m !== null && m >= 1000);
  if (montos.length !== 1) return null;
  const objeto = norm.match(RE_OBJETO_COMPRA);
  const quien = PARA_QUIEN.find(([re]) => re.test(norm))?.[1];
  const descripcion = `${objeto ? `${ARTICULO[objeto[1]]} ${objeto[2]}` : 'esa compra'}${quien ? ` para ${quien}` : ''}`;
  return { descripcion, monto: montos[0] };
}

export function esRegistroExplicito(texto: string): boolean {
  return /^(?:(?:hoy|ayer|ya)\s+)?(?:registre|registra|registrar|anota|anotar|gaste|pague|compre|recibi|me pagaron)\b/.test(normalizarNombre(texto));
}

export function esConsultaDeuda(texto: string): boolean {
  const norm = normalizarNombre(texto);
  return /\b(deudas?|tarjetas?|creditos?|prestamos?)\b/.test(norm) &&
    /\b(recomiend\w*|consejo|conviene|pagar|pago|debo|deudas?|ayud\w*)\b/.test(norm) &&
    !esRegistroExplicito(texto) && !/\b(cuanto gaste|cuanto he gastado|resumen|saldo de mis cuentas)\b/.test(norm);
}

const RE_SITUACION_FUTURA = /\b(espero|esperando|me va a llegar|me van a llegar|me van a pagar|me van a consignar|me llegue|me lleguen|me llegara|me caiga|va a llegar|van a llegar|recibire|voy a recibir|me deben|tengo que)\b/;
const RE_TENENCIA = /\btengo\s+(?:(?:como|unos?|mas o menos|casi|apenas|solo|ya)\s+)*\d/;
const RE_TENENCIA_EN_LUGAR = /\btengo\b.*\ben (?:mis |los |las |la |mi |el )?(?:ahorros?|cuentas?|banco|nequi|daviplata|efectivo|cajitas?|bolsillos?)\b/;
const RE_MOVIMIENTO_HECHO = /\b(gaste|pague|compre|recibi|me pagaron|me llego|me llegaron|me consignaron|me cayo|me cayeron|transferi|abone|deposite|ahorre|saque|retire|registra|registrar|anota|anotar)\b/;

/**
 * «Tengo 600 mil en ahorros y espero 1,4 millones de prima» cuenta cómo está
 * la persona; no dice que algo haya pasado. Proponer registrarlo crea gastos
 * e ingresos que nunca ocurrieron, así que estas frases nunca son movimientos.
 * Basta un verbo de algo ya hecho («gasté», «me llegó») para que no lo sea.
 */
export function esFraseDeSituacion(norm: string): boolean {
  return (RE_SITUACION_FUTURA.test(norm) || RE_TENENCIA.test(norm) || RE_TENENCIA_EN_LUGAR.test(norm)) && !RE_MOVIMIENTO_HECHO.test(norm);
}

const sumaCompromisos = (estado: ConversacionDeuda) => (estado.compromisos ?? []).reduce((suma, c) => suma + c.monto, 0);
const listarCompromisos = (compromisos: readonly CompromisoDeuda[]) =>
  compromisos.map((c) => `**${cop(c.monto)}** de ${c.descripcion}`).join(' y ');

/**
 * La última pregunta. Con gastos registrados el asesor propone una cifra en
 * vez de dejar a la persona adivinando; sin ellos, le da una forma de pensarla.
 * Deja la propuesta en `estado.reservaSugerida` para que un «sí» la acepte.
 */
function preguntaReserva(estado: ConversacionDeuda, opciones: OpcionesDeuda, pidioAyuda: boolean): string {
  const compromisos = sumaCompromisos(estado);
  const gasto = opciones.gastoMensualCop;
  const inicio = pidioAyuda ? 'Tranqui, lo calculamos juntos.' : 'Última pregunta: ¿cuánto quieres guardar para tus gastos y compromisos? Ese dinero no lo tocamos para pagar.';
  if (gasto !== undefined && gasto > 0) {
    estado.reservaSugerida = gasto + compromisos;
    const conCompromisos = compromisos > 0 ? ` Sumándole ${listarCompromisos(estado.compromisos!)}, serían **${cop(estado.reservaSugerida)}**.` : '';
    return `${inicio}\n\nSegún lo que has registrado, en un mes gastas unos **${cop(gasto)}**.${conCompromisos} ¿Guardamos eso? Responde «sí», o dime cuánto necesitas para tus gastos del mes${compromisos > 0 ? ' y le sumo lo que vas a comprar' : ''}.`;
  }
  const guia = pidioAyuda
    ? 'Piensa en lo que gastas en un mes normal: arriendo, comida, transporte y servicios. ¿Cuánto suma, más o menos?'
    : 'Si no lo sabes, dime «no sé» y lo calculamos juntos.';
  return `${inicio}\n\n${guia}${compromisos > 0 ? ` Después le sumo ${listarCompromisos(estado.compromisos!)}.` : ''}`;
}

function sugerenciasDelPaso(pendiente: CampoDeuda, estado: ConversacionDeuda, registradas: readonly DeudaRegistrada[]): string[] {
  if (pendiente === 'deuda' && registradas.length > 0) {
    const variasConTarjeta = registradas.length > 1 && registradas.some((d) => d.cajita.tipo === 'tarjeta');
    return variasConTarjeta ? ['Sí', 'Solo mis tarjetas', 'Cancelar'] : ['Sí', 'Cancelar'];
  }
  if (pendiente === 'reserva') return estado.reservaSugerida !== undefined ? ['Sí', 'Cancelar'] : ['No sé', 'Cancelar'];
  return ['Cancelar'];
}

/**
 * El cierre: qué puede abonar, qué le queda y un consejo concreto con lo que
 * LukApp sabe de sus tarjetas. Nada de esto mueve dinero.
 */
function resultadoDeuda(estado: ConversacionDeuda, registradas: readonly DeudaRegistrada[]): string {
  const deuda = estado.deuda!;
  const ahorros = estado.ahorros!;
  const reserva = estado.reserva!;
  const compromisos = estado.compromisos ?? [];
  const paraGastos = reserva - sumaCompromisos(estado);
  const libre = Math.max(0, ahorros - reserva);
  const abono = Math.min(deuda, libre);
  const detalleReserva = compromisos.length === 0 ? ''
    : paraGastos > 0 ? `: **${cop(paraGastos)}** para tus gastos y ${listarCompromisos(compromisos)}`
      : ` para ${compromisos.map((c) => c.descripcion).join(' y ')}`;
  const lineas = [
    'Listo, con tus números queda así:',
    '',
    `• Debes **${cop(deuda)}**.`,
    `• Cuentas con **${cop(ahorros)}**${estado.dineroPorLlegar ? ', contando el pago que todavía no te llega' : ''}.`,
    `• Guardas **${cop(reserva)}**${detalleReserva}.`,
    '',
  ];
  if (libre >= deuda) {
    lineas.push(`¡Buenas noticias! Te alcanza para pagar toda la deuda y aun así guardar lo que querías: te quedarían **${cop(ahorros - deuda)}**.`);
  } else if (abono > 0) {
    lineas.push(`Puedes abonar hasta **${cop(abono)}** sin tocar lo que quieres guardar. Te quedarían **${cop(deuda - abono)}** por pagar.` +
      (ahorros >= deuda ? ` Podrías pagarla toda, pero te quedarían solo **${cop(ahorros - deuda)}**, menos de lo que quieres guardar.` : ''));
  } else {
    lineas.push(`Por ahora no te alcanza para abonar sin tocar lo que quieres guardar: necesitas guardar **${cop(reserva)}** y cuentas con **${cop(ahorros)}**. Te sugiero pagar al menos el mínimo de lo que debes y revisar si puedes guardar un poco menos.`);
  }
  const usadas = registradas.filter((d) => estado.deudaIds?.includes(d.cajita.id));
  const consejos: string[] = [];
  if (abono > 0 && libre < deuda && usadas.length > 1) {
    const conTasa = usadas.filter((d) => (d.cajita.tasaEaPct ?? 0) > 0);
    if (conTasa.length > 0) {
      const mayor = conTasa.reduce((a, b) => (b.cajita.tasaEaPct! > a.cajita.tasaEaPct! ? b : a));
      consejos.push(`Empieza por «${mayor.cajita.nombre}», que es la que más interés cobra (${mayor.cajita.tasaEaPct!.toLocaleString('es-CO')}% E.A.). A las demás págales al menos el mínimo.`);
    } else {
      consejos.push('Abona primero a la que más interés cobra y a las demás págales al menos el mínimo. Si registras la tasa de cada tarjeta en Deudas, te digo cuál es.');
    }
  }
  if (estado.dineroPorLlegar && abono > 0) consejos.push('Espera a que ese pago esté en tu cuenta antes de abonar con él.');
  if (estado.ingresosInciertos) consejos.push('Como tus ingresos pueden cambiar, guardar un poco más no sobra.');
  if (consejos.length > 0) lineas.push('', ...consejos);
  lineas.push('', 'Este cálculo no incluye intereses ni cuotas de manejo. Si quieres cambiar algo, dime por ejemplo «quiero guardar 600 mil» o «ahorros: 2,5 millones».');
  return lineas.join('\n');
}

export function continuarDeuda(
  texto: string,
  anterior?: ConversacionDeuda,
  cajitas: readonly Cajita[] = [],
  balances: Record<string, number> = {},
  opciones: OpcionesDeuda = {},
): RespuestaDeuda {
  const norm = normalizarNombre(texto);
  if (RE_SALIDA.test(norm) || esRegistroExplicito(texto)) {
    return { respuesta: null };
  }
  const registradas = deudasRegistradas(cajitas, balances);
  // Quien cuenta el dinero que tiene y además tiene deudas registradas casi
  // siempre está pensando en pagarlas: se abre la consulta con ese dato ya
  // puesto en vez de tratarlo como un gasto o pedírselo otra vez.
  const empiezaPorDisponible = !anterior && !esConsultaDeuda(texto) && registradas.length > 0 &&
    esFraseDeSituacion(norm) && leerDineroDisponible(normalizarImportes(texto)).length > 0;
  if (!anterior && !esConsultaDeuda(texto) && !empiezaPorDisponible) return { respuesta: null };
  const estado: ConversacionDeuda = { ...anterior };
  if (/\b(contrato|desempleo|sin trabajo)\b/.test(norm)) estado.ingresosInciertos = true;

  // Los datos que llegaron en este mensaje y los que ya quedaron explicados
  // con su propia frase: solo se confirma lo nuevo, sin repetir el resumen.
  const cambios = new Set<CampoDeuda>();
  // Mensajes que no traen un dato nuevo pero sí se entendieron («sigamos»).
  let reconocido = false;
  const explicados = new Set<CampoDeuda>();
  let fuente = '';
  // Lo que se guarda para gastos siempre lleva encima los compromisos ya anotados.
  // Una deuda escrita a mano ya no son las tarjetas registradas: el consejo de
  // por cuál empezar dejaría de corresponder.
  const fijar = (campo: CampoDeuda, monto: number) => {
    if (campo === 'deuda') estado.deudaIds = undefined;
    estado[campo] = campo === 'reserva' ? monto + sumaCompromisos(estado) : monto;
    estado.ultimoCampo = campo;
    cambios.add(campo);
  };
  // Una cifra escrita manda sobre el saldo de una cajita con nombre parecido
  // («600 mil en ahorros» con una cajita llamada «Ahorros» no se suma dos veces).
  const fuentesDinero = leerDineroDisponible(normalizarImportes(texto));
  if (anterior?.pendiente === 'ahorros' && fuentesDinero.length === 0 && /\b(cajita|ahorro|ahorros|cuenta)\b/.test(norm)) {
    const coincidencias = cajitas.filter(c => c.archivedAt === null &&
      ['cuenta', 'cajita'].includes(c.tipo) &&
      (` ${norm} `).includes(` ${normalizarNombre(c.nombre)} `));
    if (coincidencias.length > 1) {
      return { estado, respuesta: `Encontré varias cajitas: ${coincidencias.map(c => c.nombre).join(', ')}. ¿Cuál quieres usar para esta comparación?`, sugerencias: ['Cancelar'] };
    }
    const cajita = coincidencias[0];
    if (cajita) {
      const saldo = balances[cajita.id];
      if (!Number.isFinite(saldo) || saldo < 0) {
        return { estado, respuesta: `Encontré «${cajita.nombre}», pero no tengo un saldo válido para esta comparación. Revisa su saldo o dime cuánto quieres considerar.`, sugerencias: ['Cancelar'] };
      }
      fijar('ahorros', saldo);
      explicados.add('ahorros');
      fuente += `Tomé **${cop(saldo)}** del saldo registrado en «${cajita.nombre}». Solo lo uso para comparar; no moví dinero.\n\n`;
    }
  }
  if (estado.deuda === undefined && (!anterior || anterior.pendiente === 'deuda')) {
    const eleccion = elegirDeudasRegistradas(norm, registradas, anterior?.pendiente === 'deuda');
    if (eleccion && 'ambiguas' in eleccion) {
      estado.pendiente = 'deuda';
      return { estado, respuesta: `Tienes varias tarjetas registradas: ${listarDeudas(eleccion.ambiguas)}. ¿Cuál quieres considerar? También puedes decir «todas» o escribir otro saldo.`, sugerencias: ['Todas', 'Cancelar'] };
    }
    // Al empezar no hace falta avisar: la pregunta normal ya pide el saldo.
    if (eleccion && 'sinRegistro' in eleccion && anterior) {
      const queFalta = eleccion.sinRegistro === 'tarjeta' ? 'tarjetas de crédito' : 'deudas';
      return { estado, respuesta: `No tengo ${queFalta} con saldo registradas en LukApp. Dime el saldo total, por ejemplo «2 millones», o regístralas en Deudas para que las tenga en cuenta.\n\n${PREGUNTAS.deuda}`, sugerencias: ['Cancelar'] };
    }
    if (eleccion && 'elegidas' in eleccion) {
      const total = eleccion.elegidas.reduce((suma, d) => suma + d.saldo, 0);
      const detalle = eleccion.elegidas.length > 1 ? ` (${listarDeudas(eleccion.elegidas)})` : '';
      fijar('deuda', total);
      explicados.add('deuda');
      estado.deudaIds = eleccion.elegidas.map((d) => d.cajita.id);
      fuente += `Tomé **${cop(total)}** del saldo registrado de ${eleccion.descripcion}${detalle}. Solo lo uso para comparar; no moví dinero.\n\n`;
    }
  } else if (anterior?.pendiente && estado.deuda !== undefined) {
    // La deuda ya está, pero la persona aclara cuál es («son las de mis
    // tarjetas»). Si es la misma, se le confirma; si es otra, se cambia. Nunca
    // es un «no entendí»: está hablando justo de lo que se está calculando.
    const eleccion = elegirDeudasRegistradas(norm, registradas, false);
    if (eleccion && 'elegidas' in eleccion) {
      const total = eleccion.elegidas.reduce((suma, d) => suma + d.saldo, 0);
      const ids = eleccion.elegidas.map((d) => d.cajita.id);
      const mismas = estado.deuda === total && ids.length === (estado.deudaIds ?? []).length && ids.every((id) => estado.deudaIds?.includes(id));
      reconocido = true;
      if (mismas) {
        fuente += `Sí, ya estoy usando el saldo de ${eleccion.descripcion}: **${cop(total)}**.\n\n`;
      } else {
        const detalle = eleccion.elegidas.length > 1 ? ` (${listarDeudas(eleccion.elegidas)})` : '';
        fijar('deuda', total);
        explicados.add('deuda');
        estado.deudaIds = ids;
        fuente += `Listo, ahora tomo solo ${eleccion.descripcion}${detalle}: **${cop(total)}**.\n\n`;
      }
    }
  }
  if (anterior?.pendiente && RE_SEGUIR.test(norm)) reconocido = true;
  const correccion = normalizarImportes(texto).match(/^(?:no\s*[,;]?\s*)?(?:perdon\s*[,;]?\s*(?:eran?|son)?|eran?|corrijo|me equivoque\s*[,;]?\s*(?:eran?|son)?)\s*:?\s*(.+)$/);
  if (correccion) {
    const montoCorregido = leerMontoConversacion(correccion[1].replace(/[.!]$/, '').trim());
    if (estado.ultimoCampo && montoCorregido !== null && (estado.ultimoCampo !== 'deuda' || montoCorregido > 0)) {
      fijar(estado.ultimoCampo, montoCorregido);
    }
  }
  if (fuentesDinero.length > 0) {
    const total = fuentesDinero.reduce((suma, f) => suma + f.monto, 0);
    fijar('ahorros', total);
    if (fuentesDinero.length > 1) {
      explicados.add('ahorros');
      fuente += `Sumé ${listarCompromisos(fuentesDinero.map((f) => ({ monto: f.monto, descripcion: f.fuente })))}: cuentas con **${cop(total)}**.\n\n`;
    }
    if (fuentesDinero.some((f) => f.fuente !== 'ahorros') && /\b(espero|esperando|me llegue|me llega|me va a llegar|me van a pagar|me pagan)\b/.test(norm)) {
      estado.dineroPorLlegar = true;
      fuente += 'Cuento ese pago aunque todavía no te llega: si se demora o llega menos, cambia el resultado.\n\n';
    }
  }
  // Una compra que la persona quiere hacer con ese dinero se aparta con lo que guarda.
  const compromiso = anterior ? leerCompromiso(texto) : null;
  if (compromiso) {
    // La misma compra con otro precio corrige el precio; no se aparta dos veces.
    // «La air fryer cuesta 250 mil» la nombra sin el verbo comprar: se reconoce
    // por el nombre, y si solo hay una compra anotada, se entiende que es esa.
    const anotados = estado.compromisos ?? [];
    const nucleo = (c: CompromisoDeuda) => normalizarNombre(c.descripcion.replace(/^(el|la|los|las) /, '').replace(/ para .*$/, ''));
    const previo = anotados.find((c) => c.descripcion === compromiso.descripcion) ??
      anotados.find((c) => nucleo(c) !== 'esa compra' && (` ${norm} `).includes(` ${nucleo(c)} `)) ??
      (compromiso.descripcion === 'esa compra' && anotados.length === 1 && !/\b(otra|otro|tambien|ademas)\b/.test(norm) ? anotados[0] : undefined);
    if (previo) compromiso.descripcion = previo.descripcion;
    const diferencia = compromiso.monto - (previo?.monto ?? 0);
    estado.compromisos = [...(estado.compromisos ?? []).filter((c) => c !== previo), compromiso];
    if (estado.reserva !== undefined) estado.reserva += diferencia;
    if (estado.reservaSugerida !== undefined) estado.reservaSugerida += diferencia;
    fuente += previo
      ? `Corregí el precio de ${compromiso.descripcion}: ahora aparto **${cop(compromiso.monto)}**.\n\n`
      : `Aparto **${cop(compromiso.monto)}** para ${compromiso.descripcion}: lo sumo a lo que guardas. 🎁\n\n`;
  }
  for (const campo of ['deuda', 'ahorros', 'reserva'] as const) {
    if (campo === 'ahorros' && fuentesDinero.length > 0) continue;
    const etiqueta = {
      deuda: '(?:(?:el |mi |la )?(?:deuda|saldo(?: total)?(?: pendiente)?)|debo)',
      ahorros: '(?:(?:mis |los )?ahorros|tengo ahorrados?|he ahorrado|(?:mi |la )?prima|tengo disponibles?)',
      reserva: '(?:(?:mi |la )?reserva|(?:necesito|quiero|tengo que|debo) (?:conservar|guardar|dejar))',
    }[campo];
    const valor = normalizarImportes(texto).match(new RegExp(`(?:^|[,;\\n]\\s*)${etiqueta}\\s*(?:es|son|de|:)?\\s*(.+?)(?=[,;]\\s*[a-z]|$)`))?.[1];
    const monto = valor === undefined ? null : leerMontoConversacion(valor.replace(/[.!]$/, '').trim());
    if (monto !== null && (campo !== 'deuda' || monto > 0)) fijar(campo, monto);
  }
  // Solo quitar envolturas inequívocas de respuesta. No extraer el primer
  // número de cualquier frase: podría ser una cuota, una fecha o un interés.
  const respuestaBreve = normalizarImportes(texto)
    .replace(/^(?:son|es|serian|seria|en total son|en total es)\s+/, '')
    .replace(/[.!]$/, '').trim();
  const monto = leerMontoConversacion(respuestaBreve);
  if (cambios.size === 0 && !compromiso && anterior?.pendiente && monto !== null && (anterior.pendiente !== 'deuda' || monto > 0)) {
    fijar(anterior.pendiente, monto);
  }
  // «Sí» a la cifra que el asesor propuso guardar (ya incluye los compromisos).
  if (cambios.size === 0 && anterior?.pendiente === 'reserva' && estado.reservaSugerida !== undefined && RE_ACEPTA.test(norm)) {
    estado.reserva = estado.reservaSugerida;
    estado.ultimoCampo = 'reserva';
    cambios.add('reserva');
  }
  // Con la consulta ya resuelta, un mensaje que no cambia ningún dato es otra
  // pregunta: se suelta para que la conteste el resto del asesor.
  if (anterior && !anterior.pendiente && cambios.size === 0 && !compromiso) return { respuesta: null };
  const pendiente = (['deuda', 'ahorros', 'reserva'] as const).find((campo) => estado[campo] === undefined);
  estado.pendiente = pendiente;
  if (!pendiente) return { estado, respuesta: resultadoDeuda(estado, registradas), sugerencias: ['Terminar consulta'] };

  const pidioAyuda = pendiente === 'reserva' && RE_PIDE_AYUDA.test(norm);
  const partes: string[] = [];
  let noEntendio = false;
  if (empiezaPorDisponible) {
    partes.push('Entendido: no registré ningún movimiento, lo tomo como el dinero con el que cuentas. Revisemos cuánto de eso te conviene usar para pagar lo que debes.');
  } else if (!anterior) {
    partes.push('Claro, revisemos juntos cuánto te conviene pagar sin quedarte corto. Son tres preguntas rápidas.' +
      (estado.ingresosInciertos ? ' Como mencionaste tu contrato o algo que puede afectar tus ingresos, vamos a cuidar el dinero que necesitas guardar.' : ''));
  } else if (correccion && cambios.size > 0 && estado.ultimoCampo) {
    partes.push(`Listo, corregí ese dato: ahora es **${cop(estado[estado.ultimoCampo]!)}**.`);
  } else if (RE_SEGUIR.test(norm)) {
    partes.push('Dale, sigamos.');
  } else if (cambios.size === 0 && !compromiso && !pidioAyuda && !reconocido) {
    partes.push(NO_ENTENDI[anterior.pendiente ?? 'deuda']);
    noEntendio = true;
  }
  if (fuente) partes.push(fuente.trim());
  const confirmaciones = [
    cambios.has('deuda') && !explicados.has('deuda') ? `Anotado: debes **${cop(estado.deuda!)}**.` : '',
    cambios.has('ahorros') && !explicados.has('ahorros') ? `Perfecto, cuentas con **${cop(estado.ahorros!)}**.` : '',
  ].filter(Boolean).join(' ');
  if (confirmaciones && !correccion) partes.push(confirmaciones);
  partes.push(pendiente === 'deuda' ? preguntaDeuda(registradas) : pendiente === 'ahorros' ? PREGUNTAS.ahorros : preguntaReserva(estado, opciones, pidioAyuda));
  if (!anterior) partes.push('Si en algún momento prefieres dejarlo, escribe «cancelar».');
  return { estado, respuesta: partes.join('\n\n'), sugerencias: sugerenciasDelPaso(pendiente, estado, registradas), ...(noEntendio ? { noEntendio: true as const } : {}) };
}
