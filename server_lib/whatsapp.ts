import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { idDesdeClaveIdempotencia, mensajeDeRegistro, nombreDeCategoria } from './atajos.ts';
import type { CategoriaPersonal } from '../src/features/lukapp/categorias.ts';
import type { Cajita } from '../src/features/lukapp/data/modelos.ts';
import { aprenderDe } from '../src/features/lukapp/lib/aprendizaje.ts';
import { cuentasParaMovimientosDe } from '../src/features/lukapp/lib/cuentasPanel.ts';
import { formatCop } from '../src/features/lukapp/lib/formatCop.ts';
import { parseComandoVoz } from '../src/features/lukapp/lib/parseComandoVoz.ts';
import { parseMultipleTransactions } from '../src/features/lukapp/lib/parseMultipleTransactions.ts';
import type { ParsedTransaction } from '../src/features/lukapp/lib/parseTransaction.ts';
import type { Transaction } from '../src/features/lukapp/types.ts';

/**
 * Lo que el bot de WhatsApp decide, sin red ni base de datos: validar que el
 * aviso es de Meta, entender qué escribió la persona y qué se le contesta.
 *
 * El intérprete es el mismo del dictado de la app. La diferencia es que allá
 * hay una pantalla de confirmación y aquí no, así que lo dudoso se pregunta en
 * vez de guardarse. No interviene ningún modelo de lenguaje.
 */

// ------------------------------------------------------------------- webhook

/** Meta firma el cuerpo crudo con el secreto de la app: «sha256=<hex>». */
export const validarFirmaMeta = (
  secreto: string | undefined,
  firma: string | undefined,
  cuerpo: Buffer | undefined,
): boolean => {
  if (!secreto || !firma?.startsWith('sha256=') || !cuerpo) return false;
  const esperado = createHmac('sha256', secreto).update(cuerpo).digest();
  const recibido = Buffer.from(firma.slice('sha256='.length), 'hex');
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
};

export type ContenidoEntrante =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'audio'; mediaId: string }
  | { tipo: 'boton'; id: string }
  | { tipo: 'otro' };

export interface MensajeEntrante {
  /** Id de Meta («wamid…»): el mismo si reintenta la entrega. */
  id: string;
  /** Id de la persona ante este negocio. Es con lo que se vincula la cuenta. */
  usuario: string;
  /** Solo para contestarle. Falta cuando la persona oculta su número. */
  telefono: string | null;
  contenido: ContenidoEntrante;
}

const objeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
const lista = (valor: unknown): unknown[] => (Array.isArray(valor) ? valor : []);
const texto = (valor: unknown): string | null => (typeof valor === 'string' && valor ? valor : null);

const contenidoDe = (mensaje: Record<string, unknown>): ContenidoEntrante => {
  if (mensaje.type === 'text') {
    const cuerpo = texto(objeto(mensaje.text).body);
    if (cuerpo) return { tipo: 'texto', texto: cuerpo };
  }
  if (mensaje.type === 'audio') {
    const mediaId = texto(objeto(mensaje.audio).id);
    if (mediaId) return { tipo: 'audio', mediaId };
  }
  if (mensaje.type === 'interactive') {
    const id = texto(objeto(objeto(mensaje.interactive).button_reply).id);
    if (id) return { tipo: 'boton', id };
  }
  return { tipo: 'otro' };
};

/**
 * Los mensajes de personas que trae un aviso de Meta.
 *
 * Un aviso puede juntar varios, y la mayoría no trae ninguno: son estados de
 * entrega de lo que contestó el bot. Los de `system` (cambio de número) y las
 * reacciones no piden respuesta. `sinIdentidad` cuenta los que llegaron sin el
 * id de la persona, para que quien administra se entere si Meta cambia algo.
 */
export const leerMensajes = (
  cuerpo: unknown,
  numeroPropio: string,
): { mensajes: MensajeEntrante[]; sinIdentidad: number } => {
  const mensajes: MensajeEntrante[] = [];
  let sinIdentidad = 0;
  for (const entrada of lista(objeto(cuerpo).entry)) {
    for (const cambio of lista(objeto(entrada).changes)) {
      const valor = objeto(objeto(cambio).value);
      // La misma app de Meta puede tener más números; este bot es solo de uno.
      if (objeto(valor.metadata).phone_number_id !== numeroPropio) continue;
      const contactos = lista(valor.contacts);
      for (const crudo of lista(valor.messages)) {
        const mensaje = objeto(crudo);
        const id = texto(mensaje.id);
        if (!id || mensaje.type === 'system' || mensaje.type === 'reaction') continue;
        const usuario = texto(mensaje.from_user_id)
          ?? (contactos.length === 1 ? texto(objeto(contactos[0]).user_id) : null);
        if (!usuario) {
          sinIdentidad += 1;
          continue;
        }
        mensajes.push({ id, usuario, telefono: texto(mensaje.from), contenido: contenidoDe(mensaje) });
      }
    }
  }
  return { mensajes, sinIdentidad };
};

// ------------------------------------------------------------------- conectar

/** Sin 0/O, 1/I/L ni U/V: el código se lee en pantalla y a veces se dicta. */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTWXYZ';
const LARGO_CODIGO = 8;
export const MINUTOS_CODIGO = 15;

/** «K7M2-Q9XD». Unos 39 bits que duran 15 minutos y sirven una vez. */
export const generarCodigo = (): string => {
  const letras = Array.from({ length: LARGO_CODIGO }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
  return `${letras.slice(0, 4)}-${letras.slice(4)}`;
};

export const hashCodigo = (codigo: string): string =>
  createHash('sha256').update(codigo.toUpperCase().replace(/[^A-Z0-9]/g, ''), 'utf8').digest('hex');

/** El código de «Conectar LukApp K7M2-Q9XD», o null si el mensaje no es para conectar. */
export const codigoDeConexion = (mensaje: string): string | null =>
  mensaje.match(new RegExp(`^\\s*conectar\\s+lukapp\\b\\W*([${ALFABETO}]{4}-?[${ALFABETO}]{4})\\s*$`, 'i'))?.[1]?.toUpperCase() ?? null;

/** «ju***@gmail.com»: basta para reconocer la cuenta sin dejar el correo en el chat. */
export const correoOculto = (correo: string): string => {
  const [nombre = '', dominio = ''] = correo.split('@');
  return dominio ? `${nombre.slice(0, 2)}***@${dominio}` : 'tu cuenta';
};

// --------------------------------------------------------------- interpretar

export interface ContextoPersona {
  cajitas: readonly Cajita[];
  categorias: readonly CategoriaPersonal[];
  historial: readonly Transaction[];
}

export type Interpretacion =
  | { tipo: 'movimientos'; movimientos: ParsedTransaction[] }
  /** No se guarda nada: `respuesta` dice qué falta. */
  | { tipo: 'respuesta'; respuesta: string };

export const AYUDA = [
  '🦦 Soy el bot de LukApp. Escríbeme o mándame una nota de voz con lo que gastaste:',
  '',
  '• almuerzo 18 mil',
  '• ayer 30 lucas de taxi con Nequi',
  '• mercado 120 mil y farmacia 25 mil',
  '• me pagaron 2 millones de nómina',
  '',
  'Si algo quedó mal, toca «Deshacer». Para desconectar este WhatsApp, escribe «desconectar».',
].join('\n');

export const SOLO_TEXTO_O_VOZ = '🙈 Por ahora solo entiendo texto y notas de voz. Escríbeme algo como «almuerzo 18 mil».';

const MUEVE_SALDOS = 'ℹ️ Eso mueve plata entre tus cuentas o cambia un saldo, y aquí solo anoto gastos e ingresos. Hazlo en LukApp para que tus saldos queden bien.';

/** Menos que esto no compra nada en Colombia: es «50» por «50 mil», o una hora. */
const MONTO_MINIMO = 100;
/** Diez cifras seguidas sin «mil» ni «millones» son un celular, no un gasto. */
const PARECE_TELEFONO = 1_000_000_000;
/** Más de esto en un solo mensaje no cabe bien en la respuesta ni en un reclamo. */
const MAX_MOVIMIENTOS = 10;
export const MAX_LETRAS = 600;

const ES_PREGUNTA = /\?\s*$|^\s*¿|^\s*(?:cu[aá]nt[oa]s?|c[oó]mo|qu[eé]|cu[aá]l(?:es)?|por\s+qu[eé])\b/i;

/**
 * ¿Es un traslado, un abono o un saldo, y no un gasto?
 *
 * El dictado de la app reconoce órdenes («pasa 50 mil de Nequi a Bancolombia»),
 * pero por chat se cuenta lo que ya pasó («pasé 50 mil…»). Se prueba también en
 * infinitivo. Con «pasé» o «envié» se exigen las dos cuentas propias, porque
 * «le pasé 50 mil a mi mamá de Nequi» sí es un gasto; sacar o meter plata en
 * una cuenta propia nunca lo es.
 */
const mueveSaldos = (mensaje: string, cajitas: readonly Cajita[]): boolean => {
  if (parseComandoVoz(mensaje, cajitas)) return true;
  const plano = mensaje.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const traslado = parseComandoVoz(plano.replace(/\b(?:pase|movi|envie|consigne)\b/gi, 'pasar'), cajitas);
  if (traslado?.tipo === 'transferencia' && traslado.origenId && traslado.destinoId) return true;
  return parseComandoVoz(plano.replace(/\b(?:saque|retire)\b/gi, 'sacar').replace(/\bmeti\b/gi, 'meter'), cajitas) !== null;
};

export const interpretar = (mensaje: string, contexto: ContextoPersona): Interpretacion => {
  const limpio = mensaje.trim();
  if (limpio.length > MAX_LETRAS) {
    return { tipo: 'respuesta', respuesta: '✂️ Ese mensaje es muy largo. Mándame los gastos en mensajes más cortos.' };
  }
  // Preguntar no es gastar: «¿cuánto gasté en 2026?» trae verbo y cifra.
  if (!limpio || ES_PREGUNTA.test(limpio)) return { tipo: 'respuesta', respuesta: AYUDA };

  const cajitas = [...contexto.cajitas];
  if (mueveSaldos(limpio, cajitas)) return { tipo: 'respuesta', respuesta: MUEVE_SALDOS };

  const leidos = parseMultipleTransactions(
    limpio,
    cuentasParaMovimientosDe(cajitas),
    contexto.categorias,
    aprenderDe(contexto.historial),
    contexto.historial,
  );
  if (leidos.some((p) => p.kind === 'transferencia')) return { tipo: 'respuesta', respuesta: MUEVE_SALDOS };

  // Con una parte dudosa no se guarda ninguna: si se guardara la mitad, al
  // reenviar el mensaje corregido esa mitad quedaría dos veces.
  for (const leido of leidos) {
    if (leido.amount === null || leido.amount <= 0) {
      return leido.signals.categorySource === 'default'
        ? { tipo: 'respuesta', respuesta: AYUDA }
        : { tipo: 'respuesta', respuesta: `🤔 ¿Cuánto fue? Mándamelo con el monto, por ejemplo «${limpio.slice(0, 60)} 18 mil».` };
    }
    if (leido.amount < MONTO_MINIMO) {
      return {
        tipo: 'respuesta',
        respuesta: `🤔 No lo anoté: leí ${formatCop(leido.amount)}. Si eran ${formatCop(leido.amount * 1000)}, escríbelo completo: «${leido.amount} mil».`,
      };
    }
    if (leido.amount >= PARECE_TELEFONO && leido.signals.amountSource === 'digits') {
      return { tipo: 'respuesta', respuesta: `🤔 No lo anoté: leí ${formatCop(leido.amount)}, y eso parece un teléfono. Si es un monto, escríbelo con palabras.` };
    }
  }
  if (leidos.length === 0) return { tipo: 'respuesta', respuesta: AYUDA };
  if (leidos.length > MAX_MOVIMIENTOS) {
    return { tipo: 'respuesta', respuesta: `✂️ Son ${leidos.length} movimientos. Mándamelos de a ${MAX_MOVIMIENTOS} para no equivocarme.` };
  }
  return { tipo: 'movimientos', movimientos: leidos };
};

// ------------------------------------------------------------------- guardar

export interface FilaWhatsapp {
  id: string;
  user_id: string;
  kind: 'gasto' | 'ingreso';
  amount_cop: number;
  category: string;
  description: string;
  occurred_on: string;
  raw_transcript: string;
  cuenta_id: string | null;
  cuotas_total: number | null;
  cuota_cop: number | null;
}

/**
 * El id del movimiento sale del mensaje, no del azar: si Meta entrega dos veces
 * el mismo, la base rechaza el segundo. Y «Deshacer» puede recalcularlo sin que
 * el botón cargue con ids que alguien pudiera cambiar.
 */
export const idDeMovimiento = (usuario: string, mensajeId: string, indice: number): string =>
  idDesdeClaveIdempotencia(usuario, mensajeId, String(indice), 'whatsapp');

export const aFilas = (
  movimientos: readonly ParsedTransaction[],
  usuario: string,
  mensajeId: string,
  hoy: string,
): FilaWhatsapp[] =>
  movimientos.map((m, indice) => {
    // La base exige las dos columnas juntas o ninguna.
    const enCuotas = Boolean(m.cuotasTotal && m.cuotasTotal >= 2 && m.cuotaCop && m.cuotaCop > 0);
    return {
      id: idDeMovimiento(usuario, mensajeId, indice),
      user_id: usuario,
      kind: m.kind === 'ingreso' ? 'ingreso' : 'gasto',
      amount_cop: m.amount!,
      category: m.category,
      description: m.description.slice(0, 120),
      occurred_on: m.dateOverride ?? hoy,
      raw_transcript: m.raw.slice(0, MAX_LETRAS),
      cuenta_id: m.cuentaId,
      cuotas_total: enCuotas ? m.cuotasTotal! : null,
      cuota_cop: enCuotas ? m.cuotaCop! : null,
    };
  });

const PREFIJO_DESHACER = 'deshacer';
export const botonDeshacer = (cuantos: number, mensajeId: string): string => `${PREFIJO_DESHACER}:${cuantos}:${mensajeId}`;

export const leerBotonDeshacer = (id: string): { cuantos: number; mensajeId: string } | null => {
  const partes = id.match(/^deshacer:(\d{1,2}):(.+)$/);
  const cuantos = Number(partes?.[1]);
  return partes && cuantos >= 1 && cuantos <= MAX_MOVIMIENTOS ? { cuantos, mensajeId: partes[2]! } : null;
};

// ---------------------------------------------------------------- respuestas

const DIA_CORTO = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/** La confirmación: es lo único que la persona ve, así que lleva todo lo que se guardó. */
export const respuestaDeRegistro = (
  filas: readonly FilaWhatsapp[],
  contexto: ContextoPersona,
  hoy: string,
  /** Lo que se entendió de una nota de voz, para que un error de oído se note. */
  oido: string | null = null,
): string => {
  const propias = contexto.categorias.map((c) => ({ id: c.id, nombre: c.nombre }));
  const extras = (fila: FilaWhatsapp): string => [
    fila.occurred_on === hoy ? null : `📅 ${DIA_CORTO.format(new Date(`${fila.occurred_on}T12:00:00Z`))}`,
    fila.cuotas_total ? `${fila.cuotas_total} cuotas de ${formatCop(fila.cuota_cop!)}` : null,
  ].filter(Boolean).map((extra) => ` · ${extra}`).join('');
  const cuentaDe = (fila: FilaWhatsapp) => contexto.cajitas.find((c) => c.id === fila.cuenta_id)?.nombre ?? null;

  const lineas = filas.length === 1
    ? [mensajeDeRegistro({
        tipo: filas[0]!.kind,
        monto: filas[0]!.amount_cop,
        comercio: filas[0]!.description,
        categoria: nombreDeCategoria(filas[0]!.category, propias),
        cuenta: cuentaDe(filas[0]!),
      }, 'guardado') + extras(filas[0]!)]
    : [
        `✅ Anoté ${filas.length} movimientos en LukApp:`,
        ...filas.map((fila) => {
          const cuenta = cuentaDe(fila);
          return `• ${fila.kind === 'ingreso' ? 'Ingreso' : 'Gasto'} ${formatCop(fila.amount_cop)} · ${fila.description} · ${nombreDeCategoria(fila.category, propias)}${cuenta ? ` · ${cuenta}` : ''}${extras(fila)}`;
        }),
      ];
  return [...(oido ? [`🎙️ «${oido.slice(0, 200)}»`] : []), ...lineas].join('\n');
};
