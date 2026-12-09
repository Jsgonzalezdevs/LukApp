import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { categorizarDescripcion } from './plantillas/categorizar.ts';
import { aprenderDe } from '../src/features/lukapp/lib/aprendizaje.ts';
import { normalizeWord } from '../src/features/lukapp/lib/numerals.ts';
import { formatCop } from '../src/features/lukapp/lib/formatCop.ts';
import { CATEGORIES, CATEGORY_LABELS, type Category, type Transaction } from '../src/features/lukapp/types.ts';

/**
 * El puente entre un pago con el teléfono y una fila del libro.
 *
 * Lo que pasa por fuera de este fichero: el iPhone dispara un Atajo cuando se
 * hace un pago con Apple Pay, el Atajo lee monto, comercio y fecha, y los manda
 * por `POST` a `/api/atajo/movimiento`. Aquí está lo único de eso que tiene
 * lógica de verdad —validar la llave, entender el monto, fijar el día— y está
 * separado del Express para poder probarlo sin levantar un servidor.
 *
 * Todo lo de aquí es puro salvo `generarLlave`, que necesita azar.
 */

/** Marca el texto como una llave de esta app cuando aparece suelto en un log. */
export const PREFIJO_LLAVE = 'atj_';

/**
 * Una llave nueva. 32 bytes de azar criptográfico en base64url.
 *
 * Va en una cabecera HTTP y el usuario la pega a mano en el Atajo, así que
 * base64url y no hex: mismo número de bits en dos tercios de los caracteres, y
 * sin `+`, `/` ni `=` que se rompan al copiar o al ir en una URL.
 */
export const generarLlave = (): string => PREFIJO_LLAVE + randomBytes(32).toString('base64url');

/**
 * Lo único que se guarda de una llave.
 *
 * La tabla nunca ve el texto de la llave: guarda esto. Es sha256 pelado y no un
 * bcrypt/argon a propósito — lo que protege a una contraseña de un ataque de
 * diccionario es que la contraseña es adivinable, y estas son 256 bits de azar
 * uniforme. No hay diccionario que las alcance, y sha256 se puede calcular en
 * cada petición sin volver lenta una ruta que el teléfono llama al pagar.
 */
export const hashLlave = (llave: string): string =>
  createHash('sha256').update(llave.trim(), 'utf8').digest('hex');

interface CuentaParaAtajo {
  id: string;
  nombre: string;
  tipo: string;
  clase_cuenta: string | null;
  archived_at: string | null;
}

/** Las cuentas antiguas de Nequi pueden no tener clase, aunque la app las reconozca como billeteras. */
export const seleccionarCuentaNequi = (
  cuentas: readonly CuentaParaAtajo[],
  cuentaId?: unknown,
): CuentaParaAtajo | null => {
  const candidatas = cuentas.filter((cuenta) =>
    cuenta.tipo === 'cuenta'
    && cuenta.archived_at === null
    && /nequi/i.test(cuenta.nombre)
    && (cuenta.clase_cuenta === 'billetera' || cuenta.clase_cuenta === null),
  );
  return typeof cuentaId === 'string'
    ? candidatas.find((cuenta) => cuenta.id === cuentaId) ?? null
    : candidatas.length === 1 ? candidatas[0] : null;
};

/**
 * La cuenta o tarjeta de un banco a la que pertenece un aviso.
 *
 * Solo se asocia cuando no hay duda: una única cuenta activa cuyo nombre
 * nombra al banco. Con cero o varias, el movimiento entra sin cuenta en vez de
 * fallar — perder el gasto por no saber de qué bolsillo salió sería peor que
 * dejar que la persona lo asocie después en la app.
 */
export const seleccionarCuentaDeBanco = (
  cuentas: readonly CuentaParaAtajo[],
  banco: RegExp,
  medio: 'cuenta' | 'tarjeta',
): CuentaParaAtajo | null => {
  const candidatas = cuentas.filter((cuenta) =>
    cuenta.tipo === medio && cuenta.archived_at === null && banco.test(cuenta.nombre),
  );
  return candidatas.length === 1 ? candidatas[0] : null;
};

/**
 * ¿Es un aviso del banco o el mensaje de alguien que nombra a Bancolombia?
 *
 * Importa cuando el atajo salta solo con cada mensaje que dice «Bancolombia»:
 * un amigo que escribe «¿ya me pagaste los $20.000 por Bancolombia?» trae verbo
 * y monto, y no debe volverse un gasto. Los avisos de verdad empiezan por el
 * nombre del banco («Bancolombia: …», «Bancolombia le informa …») o traen el
 * producto enmascarado (*1234) o la fecha del movimiento.
 */
export const pareceAvisoDelBanco = (texto: string): boolean =>
  /^\W*bancolombia\b/i.test(texto.trim())
  || /\b(le|te) informa\b/i.test(texto)
  || /\*{1,2}\s?\d{3,4}\b/.test(texto)
  || /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(texto);

/** Ventana en la que dos avisos del mismo monto se tienen por el mismo pago. */
export const MINUTOS_GEMELO = 10;

export interface MovimientoReciente {
  id: string;
  cuenta_id: string | null;
}

/**
 * El mismo pago visto por dos caminos.
 *
 * Pagar con Apple Pay una tarjeta de Bancolombia o de Nequi dispara el atajo de
 * Wallet y, segundos después, llega el SMS o el aviso del banco: sin esto el
 * gasto quedaría dos veces. Quien llama ya filtró por persona, tipo, monto, día
 * y los últimos MINUTOS_GEMELO; aquí se decide cuál es el gemelo sin confundir
 * dos compras iguales por el mismo camino (dos cafés de $5.000 son dos gastos):
 *
 * - Apple Pay nunca trae cuenta, así que su gemelo es uno que sí la trae (el
 *   del banco, o uno anotado a mano en esa cuenta). Otro de Apple Pay no cuenta.
 * - El banco trae su cuenta, así que su gemelo es uno sin cuenta (el de Apple
 *   Pay o el que anotaste a mano). Otro aviso del banco ya tiene cuenta.
 *
 * Si el aviso del banco no pudo asociarse a una cuenta, no hay cómo distinguir
 * y se guarda: un doble que se borra es mejor que un gasto perdido.
 */
export const buscarGemelo = (
  origen: string,
  cuentaNueva: string | null,
  recientes: readonly MovimientoReciente[],
): MovimientoReciente | null => {
  if (origen === 'apple_pay') return recientes.find((m) => m.cuenta_id !== null) ?? null;
  if ((origen === 'bancolombia' || origen === 'nequi') && cuentaNueva) {
    return recientes.find((m) => m.cuenta_id === null) ?? null;
  }
  return null;
};

/** Deriva el UUID del movimiento desde una clave estable que el Atajo conserva. */
export const idDesdeClaveIdempotencia = (usuario: string, clave: string, evento: string, origen = 'nequi'): string => {
  const huellaEvento = createHash('sha256').update(evento.slice(0, 2000), 'utf8').digest('hex');
  const bytes = createHash('sha256')
    .update(`lukapp:atajo-${origen}:${usuario}:${clave.trim()}:${huellaEvento}`, 'utf8')
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** Los últimos cuatro caracteres: lo justo para reconocerla en una lista. */
export const pistaDeLlave = (llave: string): string => llave.trim().slice(-4);

/** Cuántos caracteres tiene una llave bien copiada: el prefijo y 32 bytes en base64url. */
export const LARGO_LLAVE = PREFIJO_LLAVE.length + Math.ceil((32 * 8) / 6);

/**
 * Por qué no valió una llave, en palabras para la Auditoría.
 *
 * Esto NUNCA se le contesta al teléfono: a quien llama se le dice siempre lo
 * mismo, para no confirmarle a un extraño que una llave existe. Pero a quien
 * administra le sirve saber cuál de las tres cosas pasó, porque cada una se
 * arregla distinto: una revocada que sigue en un atajo, una cuenta que se borró
 * con el atajo todavía instalado, o una llave que se pegó a medias.
 *
 * Si lo que llegó ni siquiera parece una llave no se muestra ni un carácter:
 * pudo ser una contraseña pegada en el campo equivocado.
 */
export const motivoLlaveRechazada = (
  llave: string,
  fila: { pista?: string | null; revocada_en: string | null } | null,
): string => {
  const limpia = llave.trim();
  if (fila?.revocada_en) {
    const dia = new Date(fila.revocada_en).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    return `La llave ···${fila.pista || pistaDeLlave(limpia)} se revocó el ${dia} y un atajo la sigue usando.`;
  }
  if (!limpia.startsWith(PREFIJO_LLAVE)) {
    return `Lo que llegó no es una llave de LukApp (${limpia.length} caracteres, no empieza por ${PREFIJO_LLAVE}).`;
  }
  if (limpia.length !== LARGO_LLAVE) {
    return `La llave ···${pistaDeLlave(limpia)} llegó incompleta o con algo de más: ${limpia.length} caracteres en vez de ${LARGO_LLAVE}.`;
  }
  return `La llave ···${pistaDeLlave(limpia)} no existe: se borró con su cuenta o nunca se creó.`;
};

/**
 * La llave que trae una cabecera HTTP.
 *
 * Se acepta `Bearer <llave>` y también la llave pelada. No es dejadez: en la
 * app Atajos las cabeceras se escriben en dos campitos de texto, y escribir
 * "Bearer " delante del valor es justo el paso que la gente se salta. Rechazar
 * por eso sería fallar por una formalidad que aquí no distingue nada.
 */
export const llaveDeCabecera = (encabezado: string | null | undefined): string | null => {
  if (!encabezado) return null;
  const limpio = encabezado.trim();
  const sinPrefijo = /^bearer\s+/i.test(limpio) ? limpio.replace(/^bearer\s+/i, '').trim() : limpio;
  return sinPrefijo.length > 0 ? sinPrefijo : null;
};

/** Más allá de esto no hay pago, hay un dedo que se quedó pegado en el 0. */
const MAX_PESOS = 999_999_999_999;

/**
 * Cuántos pesos son, escríbalo como lo escriba el teléfono.
 *
 * El problema real: el monto llega como texto ya formateado, y ni Apple ni la
 * app Atajos prometen en qué formato. Según la región del teléfono, veinticuatro
 * mil pesos puede salir como `24000`, `24.000`, `$24,000.00`, `24.000,00` o
 * `COP 24,000`. Y el punto es lo peligroso: en Colombia `24.000` son veinticuatro
 * mil, en Estados Unidos son veinticuatro.
 *
 * La regla que desempata: el ÚLTIMO separador es decimal solo si le siguen
 * exactamente dos dígitos. Con eso `24.000` y `24,000` son miles —tres dígitos—
 * y `24,000.00` y `24.000,00` son veinticuatro mil con centavos. El resto de
 * separadores son de miles y se van.
 *
 * El resultado se redondea a pesos enteros porque la columna es `bigint` y el
 * peso no tiene fracción en la práctica.
 */
export const montoEnPesos = (valor: unknown): number | null => {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) return null;
    const pesos = Math.round(valor);
    return pesos > 0 && pesos <= MAX_PESOS ? pesos : null;
  }

  if (typeof valor !== 'string') return null;

  // Fuera el símbolo de moneda, el código ISO, los espacios (incluido el
  // espacio duro que mete el formateador de iOS) y cualquier otra letra.
  const crudo = valor.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(crudo)) return null;
  // Un menos en cualquier posición: una devolución, no un gasto. No se le
  // cambia el signo y se le pasa la mano — se rechaza y se dice por qué.
  if (crudo.includes('-')) return null;

  const ultimoPunto = crudo.lastIndexOf('.');
  const ultimaComa = crudo.lastIndexOf(',');
  const corte = Math.max(ultimoPunto, ultimaComa);

  let texto: string;
  if (corte === -1) {
    texto = crudo;
  } else {
    const decimales = crudo.slice(corte + 1);
    texto =
      decimales.length === 2 && /^\d{2}$/.test(decimales)
        ? `${crudo.slice(0, corte).replace(/[.,]/g, '')}.${decimales}`
        : crudo.replace(/[.,]/g, '');
  }

  const numero = Number(texto);
  if (!Number.isFinite(numero)) return null;
  const pesos = Math.round(numero);
  return pesos > 0 && pesos <= MAX_PESOS ? pesos : null;
};

const BOGOTA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** El día de hoy en Bogotá, 'YYYY-MM-DD'. */
export const diaBogotaHoy = (ahora: Date = new Date()): string => BOGOTA.format(ahora);

const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * El día calendario en Bogotá al que pertenece la fecha que mandó el teléfono.
 *
 * Sin fecha, hoy: el Atajo se dispara en el momento del pago, así que hoy no es
 * una suposición, es el caso normal.
 *
 * Con una fecha que no se entiende devuelve `null`, y quien llama responde 400.
 * Es a propósito, y es la decisión menos obvia de este fichero: lo cómodo sería
 * caer en hoy y seguir. Pero un 400 lo ve la persona —Atajos enseña el error en
 * la pantalla— y caer en hoy calladamente no lo ve nadie, así que si algún día
 * iOS cambia el formato de la fecha, la diferencia está entre enterarse el
 * primer día y descubrir en diciembre que llevas meses con los días corridos.
 */
export const diaBogota = (valor: unknown, ahora: Date = new Date()): string | null => {
  if (valor === undefined || valor === null || valor === '') return diaBogotaHoy(ahora);
  if (typeof valor !== 'string') return null;

  const limpio = valor.trim();
  if (ES_DIA.test(limpio)) {
    // El formato correcto todavía puede ser un día que no existe. `Date` acepta
    // '2026-02-31' y lo corre a marzo, así que hay que comprobar que vuelva.
    const fecha = new Date(`${limpio}T12:00:00Z`);
    return Number.isNaN(fecha.getTime()) || BOGOTA.format(fecha) !== limpio ? null : limpio;
  }

  const fecha = new Date(limpio);
  return Number.isNaN(fecha.getTime()) ? null : BOGOTA.format(fecha);
};

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un texto que el teléfono manda como descripción: sin saltos y sin novela. */
const limpiarTexto = (valor: unknown, maximo: number): string =>
  typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, maximo) : '';

export interface CuerpoAtajo {
  /** Identifica avisos cuyo tipo debe venir explícito para evitar clasificarlos mal. */
  origen?: unknown;
  /** Texto entregado por la automatización de notificaciones de iOS. */
  notificacion?: unknown;
  /** Texto de un SMS o aviso bancario que LukApp debe leer (Bancolombia). */
  mensaje?: unknown;
  /** «si» cuando el atajo saltó solo con un mensaje, no porque alguien lo compartió. */
  automatico?: unknown;
  sms?: unknown;
  texto?: unknown;
  /** Categoría elegida en el Atajo: clave, nombre o «🍔 Comida»; también las propias. */
  categoria?: unknown;
  category?: unknown;
  Categoria?: unknown;
  lugar?: unknown;
  Lugar?: unknown;
  monto?: unknown;
  amount?: unknown;
  Amount?: unknown;
  Monto?: unknown;
  valor?: unknown;
  Valor?: unknown;
  total?: unknown;
  Total?: unknown;
  precio?: unknown;
  Precio?: unknown;
  'Transaction Amount'?: unknown;
  comercio?: unknown;
  merchant?: unknown;
  Merchant?: unknown;
  Comercio?: unknown;
  description?: unknown;
  Description?: unknown;
  establecimiento?: unknown;
  name?: unknown;
  Name?: unknown;
  payee?: unknown;
  store?: unknown;
  fecha?: unknown;
  date?: unknown;
  Date?: unknown;
  Fecha?: unknown;
  occurred_on?: unknown;
  time?: unknown;
  timestamp?: unknown;
  tipo?: unknown;
  type?: unknown;
  kind?: unknown;
  cuentaId?: unknown;
  cuenta_id?: unknown;
  account_id?: unknown;
  card?: unknown;
  id?: unknown;
  idempotency_key?: unknown;
  uuid?: unknown;
  transaction_id?: unknown;
  [key: string]: unknown;
}

/** La fila tal cual entra a `public.transacciones`. */
export interface FilaMovimiento {
  id: string;
  user_id: string;
  kind: 'gasto' | 'ingreso';
  amount_cop: number;
  category: string;
  description: string;
  occurred_on: string;
  raw_transcript: string;
  cuenta_id: string | null;
}

export type ResultadoAtajo = { fila: FilaMovimiento } | { error: string };

export interface VistaPreviaAtajo {
  monto: number;
  comercio: string;
  fecha: string;
  tipo: 'gasto' | 'ingreso';
  categoria: string;
}

export type ResultadoVistaPreviaAtajo = { vista: VistaPreviaAtajo } | { error: string };

export type ResultadoNotificacionNequi =
  | { cuerpo: CuerpoAtajo }
  | { error: string };

export interface TransferenciaSmsBancolombia {
  monto: number;
  comercio: string;
  fecha: string;
}

/**
 * Convierte avisos conocidos de Nequi en los campos del endpoint del Atajo.
 *
 * Solo se reconocen confirmaciones redactadas como movimientos completados.
 * Una transferencia Transfiya pendiente no equivale a dinero recibido, así
 * que se rechaza mientras no aparezca la confirmación posterior de abono.
 * El texto original se procesa en memoria y no se guarda en la transacción.
 */
export const normalizarNotificacionNequi = (
  cuerpo: CuerpoAtajo,
  ahora: Date = new Date(),
): ResultadoNotificacionNequi => {
  if (typeof cuerpo.notificacion !== 'string') {
    return { error: 'Falta el texto de la notificación de Nequi' };
  }

  const texto = cuerpo.notificacion.replace(/\s+/g, ' ').trim();
  if (!texto) return { error: 'La notificación de Nequi está vacía' };

  const idRecibido = cuerpo.id ?? cuerpo.uuid ?? cuerpo.transaction_id;
  if (idRecibido !== undefined && (typeof idRecibido !== 'string' || !ES_UUID.test(idRecibido))) {
    return { error: 'El identificador de la notificación debe ser un UUID válido' };
  }
  // La vista previa admite que falte un UUID. El endpoint exige uno para guardar
  // movimientos reales, de modo que un reintento de la misma ejecución conserve
  // el identificador y no cree una segunda fila.
  const id = typeof idRecibido === 'string' ? idRecibido.toLowerCase() : randomUUID();

  if (/transfiya/i.test(texto) && /\b(te envi[oó]|pendiente|acepta|rechaza|por recibir)\b/i.test(texto)) {
    return { error: 'La transferencia Transfiya sigue pendiente; espera la confirmación de que la plata ya llegó' };
  }

  const montos = [...texto.matchAll(/\$\s*([\d][\d.,'’]*)\s*(COP|pesos?)?|\b([\d][\d.,'’]*)\s*(COP|pesos?)\b/gi)];
  if (montos.length !== 1) {
    return { error: montos.length ? 'La notificación tiene varios montos y no se puede identificar cuál registrar' : 'No encontramos un monto en la notificación de Nequi' };
  }
  const coincidenciaMonto = montos[0];
  const monto = montoEnPesos((coincidenciaMonto[1] ?? coincidenciaMonto[3]).replace(/['’]/g, ''));
  if (monto === null) return { error: 'El monto de la notificación no se entiende' };

  const ingreso = /\b(?:acabas de recibir plata de|recibiste plata de|recibiste un pago de|te lleg[oó] plata de)\b/i.test(texto);
  const gasto = /\b(?:pagaste|acabas de pagar|enviaste plata a|enviaste dinero a|transferiste plata a)\b/i.test(texto);
  if (ingreso === gasto) {
    return { error: 'No pudimos distinguir con seguridad si la notificación es un ingreso o un gasto' };
  }

  const antesDelMonto = texto.slice(0, coincidenciaMonto.index ?? 0);
  const comercio = ingreso
    ? antesDelMonto.match(/(?:acabas de recibir plata de|recibiste plata de|recibiste un pago de|te lleg[oó] plata de)\s+(.+?)\s*$/i)?.[1]
    : texto.match(/\b(?:pagaste|acabas de pagar)\s+(?:COP\s*)?\$?\s*[\d][\d.,'’]*\s*(?:COP|pesos?)?\s+(?:en|a)\s+(.+?)(?:[.!]|$)/i)?.[1]
      ?? antesDelMonto.match(/\b(?:enviaste plata a|enviaste dinero a|transferiste plata a)\s+(.+?)\s*$/i)?.[1];

  const descripcion = typeof comercio === 'string'
    ? comercio.replace(/[.!]+$/, '').replace(/\s+(?:por|por valor de|en total)\s*$/i, '').trim().slice(0, 120)
    : '';
  if (!descripcion) return { error: 'No pudimos reconocer quién envió o recibió la plata' };

  return {
    cuerpo: {
      origen: 'nequi',
      id,
      monto,
      comercio: descripcion,
      fecha: cuerpo.fecha ?? cuerpo.date ?? diaBogotaHoy(ahora),
      tipo: ingreso ? 'ingreso' : 'gasto',
      cuentaId: cuerpo.cuentaId ?? cuerpo.cuenta_id ?? cuerpo.account_id,
    },
  };
};

/**
 * Extrae los tres datos necesarios de una transferencia Bre-B saliente.
 *
 * Es la lectura estricta de un solo formato. El endpoint usa
 * `normalizarMensajeBancolombia`, que cubre también compras, pagos y abonos:
 * leer en el iPhone con expresiones de Atajos resultó frágil (cada cambio de
 * redacción del banco obligaba a reinstalar el atajo). El SMS se lee en
 * memoria y de él solo se guarda el nombre del comercio.
 */
export const transferenciaDesdeSmsBancolombia = (
  mensaje: string,
): TransferenciaSmsBancolombia | null => {
  const coincidencia = mensaje.match(
    /transferiste\s+\$?([\d.,]+)\s+a\s+la llave\s+\d+\s+desde tu cuenta\s+\*?\d+\s+a\s+(.+?)\s+el\s+(\d{2})\/(\d{2})\/(\d{2})\s+a\s+las\s+\d{1,2}:\d{2}/i,
  );
  if (!coincidencia) return null;

  const monto = montoEnPesos(coincidencia[1]);
  const comercio = limpiarTexto(coincidencia[2], 120);
  const dia = Number(coincidencia[3]);
  const mes = Number(coincidencia[4]);
  const anio = 2000 + Number(coincidencia[5]);
  const fecha = `${anio.toString().padStart(4, '0')}-${mes.toString().padStart(2, '0')}-${dia.toString().padStart(2, '0')}`;
  const validacionFecha = new Date(`${fecha}T12:00:00Z`);

  if (
    monto === null ||
    !comercio ||
    Number.isNaN(validacionFecha.getTime()) ||
    validacionFecha.toISOString().slice(0, 10) !== fecha
  ) {
    return null;
  }

  return { monto, comercio, fecha };
};

/**
 * Por qué no se anotó un aviso, que decide qué ve la persona:
 * `ignorar` — no era un movimiento (un código, una promoción): silencio.
 * `omitir`  — era un movimiento que no se cuenta (retiro, pago de tarjeta): se avisa.
 * `pedir`   — era un movimiento que no se pudo leer: el atajo pregunta los datos.
 */
export type MotivoRechazoAviso = 'ignorar' | 'omitir' | 'pedir';

export type ResultadoMensajeBancolombia =
  | { cuerpo: CuerpoAtajo & { medio: 'cuenta' | 'tarjeta' } }
  | { error: string; motivo: MotivoRechazoAviso };

/** Un monto de pesos tal como lo escribe un aviso: `$18,000.00`, `COP4.490,00`, `$ 45.000`. */
const MONTO_EN_AVISO = /(?:COP|\$)\s*(\d[\d.,]*\d|\d)/gi;

/** Lo que va tras «en», «a» o «de» hasta donde el aviso pasa a hablar de otra cosa. */
const FIN_DE_NOMBRE = String.raw`(?=\s+(?:con\s+tu|desde|en\s+(?:tu|su)|por\s+(?:COP|\$)|el\s+\d{1,2}\/|a\s+las\s+\d)|\s+\d{1,2}:\d{2}|[.,;](?:\s|$)|\s+T\.?\s?(?:Cred|Deb)|$)`;

const nombreLimpio = (valor: string | undefined): string =>
  (valor ?? '').replace(/\s+/g, ' ').replace(/[.,;:]+$/, '').trim().slice(0, 120);

/**
 * Lee un SMS o aviso de Bancolombia y devuelve los campos del endpoint.
 *
 * Los avisos cambian de redacción con los años («Bancolombia le informa Compra
 * por…», «Bancolombia: Compraste COP…»), así que no se ata a una plantilla
 * entera: busca el verbo que dice qué pasó, el primer monto que no es un saldo,
 * la fecha dd/mm/aa y el nombre que sigue a «en», «a» o «de». Lo que no es un
 * gasto ni un ingreso real —retiros, avances, pagos a la propia tarjeta,
 * operaciones rechazadas— se rechaza con un motivo, para no inflar el mes.
 *
 * El texto se procesa en memoria: a la fila solo llega el nombre del comercio.
 */
export const normalizarMensajeBancolombia = (
  cuerpo: CuerpoAtajo,
  ahora: Date = new Date(),
): ResultadoMensajeBancolombia => {
  const crudo = [cuerpo.mensaje, cuerpo.sms, cuerpo.texto, cuerpo.notificacion].find(
    (valor): valor is string => typeof valor === 'string' && valor.trim().length > 0,
  );
  if (!crudo) return { error: 'Falta el texto del mensaje de Bancolombia', motivo: 'pedir' };

  const texto = crudo.replace(/\s+/g, ' ').trim().slice(0, 1000);
  const plano = normalizeWord(texto);

  // Solo cuenta como movimiento lo redactado como hecho cumplido. «Haz tu
  // compra y gana $50.000» también dice «compra» y un monto, y es publicidad.
  const ingreso = /\b(recibiste|te consignaron|consignacion por|transferencia recibida|pago recibido|te llego|te abonamos|abonamos|reintegro|devolucion por)\b/.test(plano);
  const gasto = /\b(compraste|pagaste|transferiste|enviaste|hiciste una compra|hiciste un pago|debitamos|retiraste|(?:compra|pago|transferencia|retiro|avance) por (?:cop|\$))/.test(plano);
  // Un código de verificación o una promoción no es un movimiento: se ignora
  // sin molestar, porque la automatización corre con cada SMS del banco.
  if (!ingreso && !gasto) return { error: 'El mensaje no es un movimiento de dinero', motivo: 'ignorar' };

  if (/rechaz|declinad|no (?:fue|pudo ser) (?:exitos|aprobad|procesad)|fallid|no exitos/.test(plano)) {
    return { error: 'La operación fue rechazada, así que no hay nada que registrar', motivo: 'omitir' };
  }
  if (/\bretir(?:aste|o)\b/.test(plano)) {
    return { error: 'Un retiro es pasar plata a efectivo, no un gasto; regístralo como traslado en la app si quieres', motivo: 'omitir' };
  }
  if (/\bavance\b/.test(plano)) {
    return { error: 'Un avance es deuda de la tarjeta, no un gasto; regístralo en la tarjeta desde la app', motivo: 'omitir' };
  }
  if (/\bpag(?:aste|o)\b.{0,40}?\b(?:a|de)\s+(?:tu|la|su)\s+tarjeta|\bpagaste\s+(?:tu|la)\s+tarjeta|abono\s+a\s+(?:tu\s+)?tarjeta/.test(plano)) {
    return { error: 'El pago de la tarjeta no se registra: sus compras ya están contadas una por una', motivo: 'omitir' };
  }

  const montos = [...texto.matchAll(MONTO_EN_AVISO)].filter((m) => {
    const antes = normalizeWord(texto.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0));
    return !/(saldo|cupo|disponible)\b[^.]*$/.test(antes);
  });
  if (montos.length === 0) return { error: 'No encontramos el monto en el mensaje de Bancolombia', motivo: 'pedir' };
  const primero = montos[0];
  const monto = montoEnPesos(primero[1]);
  if (monto === null) return { error: 'El monto del mensaje no se entiende', motivo: 'pedir' };

  const tipo: 'gasto' | 'ingreso' = ingreso ? 'ingreso' : 'gasto';

  const inicioMonto = primero.index ?? 0;
  const despues = texto.slice(inicioMonto + primero[0].length);
  const antes = texto.slice(0, inicioMonto);
  const tras = (patron: string): string | undefined => despues.match(new RegExp(String.raw`^\s*` + patron + FIN_DE_NOMBRE, 'i'))?.[1];

  let comercio: string | undefined;
  if (tipo === 'ingreso') {
    // «Recibiste un pago de Nomina de EMPRESA por $…» nombra antes del monto;
    // «…transferencia por $… de MARIA en tu cuenta» lo hace después.
    comercio = antes.match(/(?:recibiste|te lleg[oó]|te consignaron)\s+(?:un\s+|una\s+)?(?:pago|transferencia|abono|consignaci[oó]n)?\s*de\s+(.+?)\s+(?:por\s*)?$/i)?.[1]
      ?? tras(String.raw`de\s+(.+?)`);
  } else if (/\btransfer/.test(plano)) {
    // Bre-B: «…a la llave 300… desde tu cuenta *6674 a NOMBRE el 09/10/26…»
    comercio = despues.match(/desde\s+tu\s+cuenta\s+\*?\d+\s+a\s+(?!la\s+cuenta)(.+?)\s+el\s+\d{1,2}\//i)?.[1]
      ?? despues.match(/a\s+la\s+cuenta\s+(\*?\s?\d+)/i)?.[1]?.replace(/^\*?\s?/, 'Cuenta *')
      ?? tras(String.raw`a\s+(?!la\s+llave)(.+?)`);
  } else {
    comercio = tras(String.raw`en\s+(.+?)`) ?? tras(String.raw`a\s+(.+?)`);
  }
  const descripcion = nombreLimpio(comercio)
    || (tipo === 'ingreso' ? 'Ingreso Bancolombia' : 'Movimiento Bancolombia');

  const fecha = texto.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/);
  let dia = diaBogotaHoy(ahora);
  if (fecha) {
    const anio = fecha[3].length === 2 ? 2000 + Number(fecha[3]) : Number(fecha[3]);
    const candidato = `${anio}-${fecha[2].padStart(2, '0')}-${fecha[1].padStart(2, '0')}`;
    // Un SMS no trae fechas del futuro; si la lectura las da, el formato no era dd/mm.
    if (diaBogota(candidato, ahora) === candidato && candidato <= diaBogotaHoy(ahora)) dia = candidato;
  }

  const medio = /\bt\.?\s?cred\b|tarjeta de credito|\btc\b/.test(plano) ? 'tarjeta' : 'cuenta';

  return {
    cuerpo: {
      origen: 'bancolombia',
      id: cuerpo.id ?? cuerpo.uuid ?? cuerpo.transaction_id,
      monto,
      comercio: descripcion,
      fecha: dia,
      tipo,
      cuentaId: cuerpo.cuentaId ?? cuerpo.cuenta_id ?? cuerpo.account_id,
      categoria: cuerpo.categoria ?? cuerpo.category ?? cuerpo.Categoria,
      medio,
    },
  };
};

/** Un texto sin emojis, signos ni tildes, para comparar nombres de categoría. */
const claveDeNombre = (valor: string): string =>
  normalizeWord(valor.replace(/[^\p{L}\p{N}\s]/gu, ' ')).replace(/\s+/g, ' ').trim();

export interface CategoriaPropia {
  id: string;
  nombre: string;
}

/**
 * La categoría que la persona eligió en el Atajo, en la forma que la guarda la app.
 *
 * Llega como la escribió o la eligió: «comida», «Comida», «🍔 Comida»,
 * «Educación» o el nombre de una categoría propia. Se acepta todo eso y se
 * devuelve la clave (`comida`) o el id de la categoría propia. Si no se
 * reconoce, `null`: quien llama cae en la categorización automática en vez de
 * inventar una categoría que la app no sabría mostrar.
 */
export const resolverCategoria = (
  valor: unknown,
  propias: readonly CategoriaPropia[] = [],
): string | null => {
  if (typeof valor !== 'string') return null;
  const clave = claveDeNombre(valor);
  if (!clave) return null;

  for (const categoria of CATEGORIES) {
    if (clave === categoria || clave === claveDeNombre(CATEGORY_LABELS[categoria])) return categoria;
  }
  const propia = propias.find((p) => claveDeNombre(p.nombre) === clave);
  if (propia) return propia.id;

  const deducida = categorizarDescripcion(clave);
  return deducida === 'otros' ? null : deducida;
};

export interface MovimientoPrevio {
  description: string | null;
  category: string | null;
  kind?: string | null;
  raw_transcript?: string | null;
}

/**
 * La categoría que la persona suele darle a este comercio.
 *
 * Primero, el mismo comercio en sus movimientos recientes: si «Tostao» siempre
 * terminó en Comida porque así lo corrigió, el Atajo no debe volver a «otros».
 * Si no está, se aprende palabra por palabra del historial como hace el
 * dictado. Sin señal, `null` y manda el diccionario general de comercios.
 */
export const categoriaPorHistorial = (
  comercio: string,
  historial: readonly MovimientoPrevio[],
): string | null => {
  const clave = claveDeNombre(comercio);
  if (!clave) return null;
  const gastos = historial.filter((m) => (m.kind ?? 'gasto') === 'gasto' && m.category && m.category !== 'ingreso');

  const igual = gastos.find((m) => m.description && claveDeNombre(m.description) === clave);
  if (igual?.category) return igual.category;

  const lexico = aprenderDe(
    gastos.map((m) => ({ rawTranscript: `${m.description ?? ''} ${m.raw_transcript ?? ''}`, category: m.category as Category }) as Transaction),
  );
  for (const palabra of clave.split(' ')) {
    const categoria = lexico.categoriaDe(palabra);
    if (categoria) return categoria;
  }
  return null;
};

/** El nombre con que la app enseña una categoría, base o propia. */
export const nombreDeCategoria = (categoria: string, propias: readonly CategoriaPropia[] = []): string => {
  if ((CATEGORIES as readonly string[]).includes(categoria)) {
    const base = categoria as Category;
    return `${EMOJI_CATEGORIA[base]} ${CATEGORY_LABELS[base]}`;
  }
  return propias.find((p) => p.id === categoria)?.nombre ?? 'Otra categoría';
};

/** Los mismos emojis de la app (categorias.ts), sin arrastrar sus iconos de React al servidor. */
const EMOJI_CATEGORIA: Record<Category, string> = {
  mercado: '🥑',
  comida: '🍔',
  transporte: '🚗',
  servicios: '💡',
  salud: '💊',
  hogar: '🏠',
  entretenimiento: '💎',
  ropa: '👕',
  educacion: '📚',
  transferencia: '🔄',
  ahorro: '🐷',
  ingreso: '💰',
  otros: '📦',
};

/**
 * La frase que el Atajo enseña en la notificación del iPhone.
 *
 * Es lo único que la persona ve del otro lado: tiene que decir en una línea si
 * quedó guardado, cuánto, dónde y en qué categoría, para que un error de
 * lectura se note en el momento y no a fin de mes.
 */
export const mensajeDeRegistro = (
  datos: { tipo: 'gasto' | 'ingreso'; monto: number; comercio: string; categoria: string; cuenta?: string | null },
  estado: 'guardado' | 'repetido' | 'prueba',
): string => {
  const que = datos.tipo === 'ingreso' ? 'Ingreso' : 'Gasto';
  const conector = datos.tipo === 'ingreso' ? 'de' : 'en';
  const detalle = `${que} de ${formatCop(datos.monto)} ${conector} ${datos.comercio} · ${datos.categoria}${datos.cuenta ? ` · ${datos.cuenta}` : ''}`;
  if (estado === 'prueba') return `🧪 Prueba correcta (no se guardó): ${detalle}`;
  if (estado === 'repetido') return `ℹ️ Ya estaba en LukApp: ${detalle}`;
  return `✅ Anotado en LukApp: ${detalle}`;
};

/** El motivo de un rechazo, listo para la notificación. */
export const mensajeDeError = (error: string): string => `⚠️ LukApp no anotó el movimiento: ${error}`;

/** Un movimiento que a propósito no se cuenta (un retiro, el pago de la tarjeta). */
export const mensajeDeOmision = (motivo: string): string => `ℹ️ LukApp no lo anotó: ${motivo}`;

/** Acepta «Gasto», «INGRESO», «egreso», «entrada»… y devuelve la forma que guarda la base. */
export const normalizarTipo = (valor: unknown): 'gasto' | 'ingreso' | null | undefined => {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor !== 'string') return null;
  const clave = claveDeNombre(valor);
  if (/^(gasto|egreso|salida|pago|compra)s?$/.test(clave)) return 'gasto';
  if (/^(ingreso|entrada|abono|recibido)s?$/.test(clave)) return 'ingreso';
  return null;
};

/**
 * De lo que mandó el Atajo a la fila que se guarda.
 *
 * Soporta de forma transparente nombres de propiedades tanto en español como
 * en inglés o con mayúsculas iniciales, que es como Apple Wallet y los Atajos
 * de iOS suelen exportar los diccionarios de transacciones (Merchant, Amount, Date).
 */
export const movimientoDesdeAtajo = (
  cuerpo: CuerpoAtajo,
  userId: string,
  ahora: Date = new Date(),
  /** La categoría ya resuelta por quien llama (elegida o aprendida); sin ella, se deduce del comercio. */
  opciones: { categoria?: string | null } = {},
): ResultadoAtajo => {
  const comercioRaw =
    cuerpo.comercio ??
    cuerpo.lugar ??
    cuerpo.Lugar ??
    cuerpo.merchant ??
    cuerpo.Merchant ??
    cuerpo.Comercio ??
    cuerpo.description ??
    cuerpo.Description ??
    cuerpo.establecimiento ??
    cuerpo.name ??
    cuerpo.Name ??
    cuerpo.payee ??
    cuerpo.store;

  const comercio = limpiarTexto(comercioRaw, 120);
  if (!comercio) return { error: 'Falta el comercio' };

  const montoRaw =
    cuerpo.monto ??
    cuerpo.amount ??
    cuerpo.Amount ??
    cuerpo.Monto ??
    cuerpo.valor ??
    cuerpo.Valor ??
    cuerpo.total ??
    cuerpo.Total ??
    cuerpo.precio ??
    cuerpo.Precio ??
    cuerpo['Transaction Amount'];

  const amount = montoEnPesos(montoRaw);
  if (amount === null) return { error: 'El monto no se entiende o no es positivo' };

  const fechaRaw =
    cuerpo.fecha ??
    cuerpo.date ??
    cuerpo.Date ??
    cuerpo.Fecha ??
    cuerpo.occurred_on ??
    cuerpo.time ??
    cuerpo.timestamp;

  const occurredOn = diaBogota(fechaRaw, ahora);
  if (occurredOn === null) return { error: 'La fecha no se entiende' };

  const tipoRaw = cuerpo.tipo ?? cuerpo.type ?? cuerpo.kind;
  const tipoLeido = normalizarTipo(tipoRaw);
  if (cuerpo.origen === 'nequi' && !tipoLeido) {
    return { error: 'El aviso de Nequi debe indicar si es gasto o ingreso' };
  }
  if (tipoLeido === null) return { error: 'El tipo tiene que ser gasto o ingreso' };
  const tipo = tipoLeido ?? 'gasto';

  const cuentaIdRaw = cuerpo.cuentaId ?? cuerpo.cuenta_id ?? cuerpo.account_id;
  if (cuentaIdRaw !== undefined && cuentaIdRaw !== null && cuentaIdRaw !== '') {
    if (typeof cuentaIdRaw !== 'string' || !ES_UUID.test(cuentaIdRaw)) {
      return { error: 'La cuenta no es un id válido' };
    }
  }

  const idRaw = cuerpo.id ?? cuerpo.uuid ?? cuerpo.transaction_id;
  if (cuerpo.origen === 'nequi' && (typeof idRaw !== 'string' || !ES_UUID.test(idRaw))) {
    return { error: 'El aviso de Nequi debe incluir un id estable para evitar duplicados' };
  }
  if (idRaw !== undefined && idRaw !== null && idRaw !== '') {
    if (typeof idRaw !== 'string' || !ES_UUID.test(idRaw)) {
      return { error: 'El id no es un UUID válido' };
    }
  }

  const id = typeof idRaw === 'string' && ES_UUID.test(idRaw) ? idRaw.toLowerCase() : randomUUID();
  const cuentaId =
    typeof cuentaIdRaw === 'string' && ES_UUID.test(cuentaIdRaw)
      ? cuentaIdRaw.toLowerCase()
      : null;

  return {
    fila: {
      id,
      user_id: userId,
      kind: tipo,
      amount_cop: amount,
      // Un ingreso que entra por aquí es un reembolso o un cobro, no un gasto
      // que adivinar: la lista de comercios solo sabe de gastos. Una categoría
      // elegida en el Atajo sí manda, sea gasto o ingreso.
      category: opciones.categoria || (tipo === 'ingreso' ? 'ingreso' : categorizarDescripcion(comercio)),
      description: comercio,
      occurred_on: occurredOn,
      raw_transcript: comercio,
      cuenta_id: cuentaId,
    },
  };
};

/** Valida los campos del Atajo sin crear una fila ni conservar el mensaje original. */
export const vistaPreviaDesdeAtajo = (
  cuerpo: CuerpoAtajo,
  ahora: Date = new Date(),
  opciones: { categoria?: string | null } = {},
): ResultadoVistaPreviaAtajo => {
  const resultado = movimientoDesdeAtajo(cuerpo, 'vista-previa', ahora, opciones);
  if ('error' in resultado) return resultado;

  return {
    vista: {
      monto: resultado.fila.amount_cop,
      comercio: resultado.fila.description,
      fecha: resultado.fila.occurred_on,
      tipo: resultado.fila.kind,
      categoria: resultado.fila.category,
    },
  };
};
