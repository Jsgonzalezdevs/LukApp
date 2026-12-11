import { normalizarNombre } from './contactos';
import type { Cajita } from '../data/modelos';

type CampoDeuda = 'deuda' | 'ahorros' | 'reserva';
export interface ConversacionDeuda {
  deuda?: number;
  ahorros?: number;
  reserva?: number;
  pendiente?: CampoDeuda;
  ultimoCampo?: CampoDeuda;
  ingresosInciertos?: boolean;
}

const PREGUNTAS: Record<CampoDeuda, string> = {
  deuda: '¿Cuál es el saldo total pendiente de esa deuda? Dime el saldo, no la cuota mensual.',
  ahorros: '¿Cuánto dinero tienes disponible para esta decisión? Suma tus ahorros y, si quieres usarla, la prima o el pago que te llega.',
  reserva: '¿Cuánto de esos ahorros necesitas conservar para tus gastos básicos y próximos compromisos? Ese será el dinero que excluyamos del pago.',
};

const EJEMPLOS: Record<CampoDeuda, string> = {
  deuda: '«900 mil» o «el saldo total es 900000»',
  ahorros: '«2 millones» o «600 mil en ahorros y 1,4 millones de prima»',
  reserva: '«500 mil» o «necesito conservar 500 mil»',
};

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

export function continuarDeuda(texto: string, anterior?: ConversacionDeuda, cajitas: readonly Cajita[] = [], balances: Record<string, number> = {}): {
  estado?: ConversacionDeuda;
  respuesta: string | null;
} {
  const norm = normalizarNombre(texto);
  if (/^(cancelar|salir|otro tema|dime mi resumen|resumen|dime mi saldo|cuanto he gastado)[?.!]*$/.test(norm) || esRegistroExplicito(texto)) {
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

  let recibidos = 0;
  let fuente = '';
  // Una cifra escrita manda sobre el saldo de una cajita con nombre parecido
  // («600 mil en ahorros» con una cajita llamada «Ahorros» no se suma dos veces).
  const fuentesDinero = leerDineroDisponible(normalizarImportes(texto));
  if (anterior?.pendiente === 'ahorros' && fuentesDinero.length === 0 && /\b(cajita|ahorro|ahorros|cuenta)\b/.test(norm)) {
    const coincidencias = cajitas.filter(c => c.archivedAt === null &&
      ['cuenta', 'cajita'].includes(c.tipo) &&
      (` ${norm} `).includes(` ${normalizarNombre(c.nombre)} `));
    if (coincidencias.length > 1) {
      return { estado, respuesta: `Encontré varias cajitas: ${coincidencias.map(c => c.nombre).join(', ')}. ¿Cuál quieres usar para esta comparación?` };
    }
    const cajita = coincidencias[0];
    if (cajita) {
      const saldo = balances[cajita.id];
      if (!Number.isFinite(saldo) || saldo < 0) {
        return { estado, respuesta: `Encontré «${cajita.nombre}», pero no tengo un saldo válido para esta comparación. Revisa su saldo o dime cuánto quieres considerar.` };
      }
      estado.ahorros = saldo;
      estado.ultimoCampo = 'ahorros';
      recibidos++;
      fuente = `Tomé **$${saldo.toLocaleString('es-CO')}** del saldo registrado en «${cajita.nombre}». Solo lo uso para comparar; no moví dinero.\n\n`;
    }
  }
  if (estado.deuda === undefined && (!anterior || anterior.pendiente === 'deuda')) {
    const eleccion = elegirDeudasRegistradas(norm, registradas, anterior?.pendiente === 'deuda');
    if (eleccion && 'ambiguas' in eleccion) {
      estado.pendiente = 'deuda';
      return { estado, respuesta: `Tienes varias tarjetas registradas: ${listarDeudas(eleccion.ambiguas)}. ¿Cuál quieres considerar? También puedes decir «todas» o escribir otro saldo.` };
    }
    // Al empezar no hace falta avisar: la pregunta normal ya pide el saldo.
    if (eleccion && 'sinRegistro' in eleccion && anterior) {
      const queFalta = eleccion.sinRegistro === 'tarjeta' ? 'tarjetas de crédito' : 'deudas';
      return { estado, respuesta: `No tengo ${queFalta} con saldo registradas en LukApp. Dime el saldo total, por ejemplo «2 millones», o regístralas en Deudas para que las tenga en cuenta.\n\n${PREGUNTAS.deuda}` };
    }
    if (eleccion && 'elegidas' in eleccion) {
      const total = eleccion.elegidas.reduce((suma, d) => suma + d.saldo, 0);
      const detalle = eleccion.elegidas.length > 1 ? ` (${listarDeudas(eleccion.elegidas)})` : '';
      estado.deuda = total;
      estado.ultimoCampo = 'deuda';
      recibidos++;
      fuente += `Tomé **${cop(total)}** del saldo registrado de ${eleccion.descripcion}${detalle}. Solo lo uso para comparar; no moví dinero.\n\n`;
    }
  }
  const correccion = normalizarImportes(texto).match(/^(?:no\s*[,;]?\s*)?(?:perdon\s*[,;]?\s*(?:eran?|son)?|eran?|corrijo|me equivoque\s*[,;]?\s*(?:eran?|son)?)\s*:?\s*(.+)$/);
  if (correccion) {
    const montoCorregido = leerMontoConversacion(correccion[1].replace(/[.!]$/, '').trim());
    if (estado.ultimoCampo && montoCorregido !== null && (estado.ultimoCampo !== 'deuda' || montoCorregido > 0)) {
      estado[estado.ultimoCampo] = montoCorregido;
      recibidos++;
    }
  }
  if (fuentesDinero.length > 0) {
    const total = fuentesDinero.reduce((suma, f) => suma + f.monto, 0);
    estado.ahorros = total;
    estado.ultimoCampo = 'ahorros';
    recibidos++;
    if (fuentesDinero.length > 1) {
      fuente += `Sumé ${fuentesDinero.map((f) => `**${cop(f.monto)}** de ${f.fuente}`).join(' y ')}: **${cop(total)}** disponibles para esta decisión.\n\n`;
    }
    if (fuentesDinero.some((f) => f.fuente !== 'ahorros') && /\b(espero|esperando|me llegue|me llega|me va a llegar|me van a pagar|me pagan)\b/.test(norm)) {
      fuente += 'Cuento ese pago aunque todavía no te llega: si se demora o llega menos, cambia el resultado.\n\n';
    }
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
    if (monto !== null && (campo !== 'deuda' || monto > 0)) {
      estado[campo] = monto;
      estado.ultimoCampo = campo;
      recibidos++;
    }
  }
  // Solo quitar envolturas inequívocas de respuesta. No extraer el primer
  // número de cualquier frase: podría ser una cuota, una fecha o un interés.
  const respuestaBreve = normalizarImportes(texto)
    .replace(/^(?:son|es|serian|seria|en total son|en total es)\s+/, '')
    .replace(/[.!]$/, '').trim();
  const monto = leerMontoConversacion(respuestaBreve);
  if (recibidos === 0 && anterior?.pendiente && monto !== null && (anterior.pendiente !== 'deuda' || monto > 0)) {
    estado[anterior.pendiente] = monto;
    estado.ultimoCampo = anterior.pendiente;
    recibidos++;
  }
  const pendiente = (['deuda', 'ahorros', 'reserva'] as const).find((campo) => estado[campo] === undefined);
  estado.pendiente = pendiente;
  const resumen = [estado.deuda === undefined ? '' : `Deuda: **${cop(estado.deuda)}**.`, estado.ahorros === undefined ? '' : `Ahorros: **${cop(estado.ahorros)}**.`, estado.reserva === undefined ? '' : `Reserva: **${cop(estado.reserva)}**.`].filter(Boolean).join(' ');
  const contexto = estado.ingresosInciertos && !anterior ? ' Como mencionaste tu contrato o una situación laboral que puede afectar tus ingresos, incluiremos el dinero que necesitas conservar.' : '';
  if (pendiente) {
    const inicio = empiezaPorDisponible
      ? 'Entendido: no registré ningún movimiento, lo tomo como el dinero con el que cuentas. Podemos compararlo con lo que debes y conservar dinero para tus compromisos.'
      : !anterior
      ? 'Podemos comparar pagar la deuda con tus ahorros y conservar dinero para tus compromisos.'
      : recibidos > 0 ? (correccion ? 'Listo, corregí el dato anterior.' : 'Gracias, ya tengo ese dato.')
        : `No pude identificar con seguridad ese monto. Puedes responder, por ejemplo, ${EJEMPLOS[anterior.pendiente ?? 'deuda']}.`;
    return { estado, respuesta: `${inicio}${contexto}\n\n${fuente}${resumen ? resumen + '\n\n' : ''}${pendiente === 'deuda' ? preguntaDeuda(registradas) : PREGUNTAS[pendiente]}${anterior ? '' : '\n\nPuedes escribir «cancelar» para salir de esta consulta.'}` };
  }
  const deuda = estado.deuda!;
  const ahorros = estado.ahorros!;
  const reserva = estado.reserva!;
  const abono = Math.min(deuda, Math.max(0, ahorros - reserva));
  const pagoTotal = ahorros >= deuda
    ? `Pagar toda la deuda dejaría **${cop(ahorros - deuda)}** de ahorros${ahorros - deuda < reserva ? ', por debajo de la reserva que indicaste' : ''}.`
    : `Tus ahorros no cubren toda la deuda: faltarían **${cop(deuda - ahorros)}**.`;
  return { estado, respuesta: `${resumen}\n\n${pagoTotal}\n\nSi conservas tu reserva, podrías destinar como máximo **${cop(abono)}** a esta deuda; quedarían **${cop(deuda - abono)}** pendientes y **${cop(ahorros - abono)}** de ahorros.${reserva > ahorros ? ' La reserva que necesitas supera tus ahorros actuales.' : ''}\n\nEsta comparación usa los montos que me diste o que tienes registrados; no incluye intereses ni comisiones. Para comparar cuotas y recomendar un plan también hacen falta la tasa de interés, el pago mínimo y tus ingresos y gastos básicos. La IA en línea puede ayudarte con ese análisis. Puedes corregir un dato con «deuda: 500 mil», «ahorros: 1 millón» o «reserva: 300 mil».` };
}
