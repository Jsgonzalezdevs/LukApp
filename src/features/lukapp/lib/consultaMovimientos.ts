import { normalizarNombre } from './contactos';
import { formatCop } from './formatCop';
import { daysBetween, shiftDays, shiftMonth } from './localDate';
import { CATEGORY_KEYWORDS } from './vocabulary';
import type { Transaction } from '../types';

/**
 * Responde con cifras exactas «¿cuánto gasté en Rappi en noviembre?».
 *
 * Lo comparten el motor local y el servidor: si cada uno sumara por su lado,
 * Luki daría una cifra sin conexión y otra con IA. Aquí no interviene ningún
 * modelo; lo que no se entiende se marca para que lo comente la IA en vez de
 * contestarse con una suma que no era. Gemelo en Android: ConsultaMovimientos.kt
 */

export type MovimientoConsultable = Pick<Transaction, 'kind' | 'amountCop' | 'occurredOn' | 'category' | 'description' | 'cuentaId'>;

export interface LibroConsulta {
  movimientos: readonly MovimientoConsultable[];
  /** Las de fábrica y las personales; pueden repetir nombre. */
  categorias: readonly { id: string; nombre: string }[];
  cuentas: readonly { id: string; nombre: string }[];
}

export interface Periodo {
  desde: string;
  hasta: string;
  /** Se lee después de «gastaste X»: «este mes», «en noviembre de 2026». */
  etiqueta: string;
}

export interface Rango extends Periodo {
  previo?: Periodo;
}

/** Todas las condiciones se cumplen a la vez: «comida con Nequi». */
export interface Tema {
  nombre: string;
  clase: 'categoria' | 'cuenta' | 'texto';
  categorias?: string[];
  cuentas?: string[];
  palabras?: string[];
  /** La palabra no aparece en ningún movimiento y se usó su categoría. */
  enLugarDe?: string;
}

export interface ConsultaMovimientos {
  tipo: 'gasto' | 'ingreso';
  temas: Tema[];
  rangos: Rango[];
  /** Pide algo más que una suma («¿por qué tanto?», «¿cuál fue el más grande?»). */
  pideAnalisis: boolean;
  noReconocido?: string;
  /** «Sin contar el arriendo»: la suma no la aplica, así que no se presenta como exacta. */
  condicionAparte?: true;
}

export interface ResultadoConsulta {
  tema: Tema | null;
  rango: Rango;
  totalCop: number;
  cantidad: number;
  anterior?: { etiqueta: string; totalCop: number; cantidad: number };
  masGrandes: { fecha: string; descripcion: string; categoria: string; montoCop: number }[];
  /** Solo sin tema: en qué se repartió. */
  porCategoria: { nombre: string; montoCop: number }[];
  historico: { totalCop: number; cantidad: number };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const DIAS_ESCRITOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const NUMEROS: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, veinte: 20, treinta: 30 };
const MES = `(${MESES.join('|')}|setiembre)`;
const ANIO = '(?: (?:de |del )?(?:ano )?(20\\d\\d))?';
const N = `(\\d{1,3}|${Object.keys(NUMEROS).join('|')})`;

const MAX_TEMAS = 3;
const MAX_RANGOS = 3;
const MAX_PALABRAS_TEMA = 3;

const RE_INTERROGA = /\b(cuant[oa]s?|cual|cuales|total|dime|muestrame|en que)\b/;
const RE_INGRESO = /\b(ingresos?|ingrese|ingresado|ingresaron|gane|ganado|recibi|recibido|me (han )?(pagaron|pagado|entro|entrado|entraron|consignaron|consignado))\b/;
const RE_GASTO = /\b(gast\w*|pague|pagado|pagamos|compre|comprado|consumi|consumido|llevo|llevamos|me (cobraron|han cobrado|costo|ha costado|salio)|se me (fue|fueron|va|van|ha ido|han ido)|cuantas veces)\b/;
/** Saldos, planes y traslados tienen su propia respuesta. */
const RE_OTRO_ASUNTO = /\b(tengo|queda|quedan|queria|saldos?|ahorr(ado|ar|e)|metas?|presupuestos?|topes?|deud\w*|debo|puedo|podria|podemos|deberia|voy a|vamos a|si (gasto|pago|compro)|recomiend\w*|conviene|falta|faltan|transferi|transferido|pase|mande|envie|suscripciones|gastos fijos|recurrentes|mil|millon|millones|lucas|palos|barras|no gaste|no pague|no compre)\b/;
const RE_ANALISIS = /\b(mas|mayor|mayores|menor|menores|menos|grandes?|caros?|caras?|promedio|diario|diarios|cada|normal|normalmente|mucho|bien|mal|por que|porque|como|cual|tendencia|reducir|bajar|bajarle|recortar|ultim[oa]s?|recientes?|por (dia|semana|mes|categoria|cuenta)|dias?|semanas?)\b/;
/** Condiciones que esta suma no sabe aplicar: mejor sin cifra que con una que no era. */
const RE_CONDICION = /\b(antes|despues|hasta|sin|excepto|salvo|aparte|fuera de|primer[oa]s?|a partir|manana|tarde|noche)\b/;
const RE_COMPARA = /\b(compar\w*|frente al?|contra|versus|vs|respecto al?)\b/;
const RE_SEGUIMIENTO = /^(y|pero)\b/;
const RE_CON_PREPOSICION = /^(y|pero) (en|con|de|por|para|a)\b/;

/** Lo que sobra de una pregunta después de quitar fechas: no nombra nada que buscar. */
const RELLENO = new Set((
  'a al ante cual cuales cuanto cuanta cuantos cuantas de del desde dime donde el ella en entonces es esa ese eso esta este esto fue fueron ha han he hemos '
  + 'hice hacer hoy la las le les lo los luki me mi mis muestrame no nos o oye para pero plata dinero pesos por porfa favor que quiero saber se si sido son su sus '
  + 'tanto total totales todo toda todos todas tu tus un una unos unas ver veces y ya yo ido va van vamos favorito hasta ahora momento solo solamente '
  + 'gastar gaste gastado gasto gastos gastando gastamos gastaste pague pagado pagamos compre comprado compras consumi consumido llevo llevamos llevas '
  + 'ingreso ingresos ingrese ingresado ingresaron gane ganado recibi recibido pagaron entro entrado entraron consignaron consignado cobraron cobrado costo costado salio '
  + 'pedi pedido use usado usando registrado registrados registre movimientos movimiento compra comparado comparacion comparando compara comparar frente contra versus vs respecto con'
).split(' '));

const dos = (valor: number): string => String(valor).padStart(2, '0');
const finDeMes = (mes: string): string => shiftDays(`${shiftMonth(mes, 1)}-01`, -1);
const menor = (a: string, b: string): string => (a < b ? a : b);
const cantidadDe = (texto: string): number => NUMEROS[texto] ?? Number(texto);
const indiceMes = (nombre: string): number => MESES.indexOf(nombre === 'setiembre' ? 'septiembre' : nombre) + 1;
/** Lunes = 0. El 1970-01-01 fue jueves. */
const diaSemana = (iso: string): number => (((daysBetween('1970-01-01', iso) + 3) % 7) + 7) % 7;
const fechaCorta = (iso: string): string => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;
const existe = (iso: string): boolean => shiftDays(iso, 0) === iso;

const rangoMes = (mes: string, hoy: string, etiqueta?: string): Rango => {
  const actual = hoy.slice(0, 7);
  const anterior = shiftMonth(mes, -1);
  const nombre = (clave: string) => `${MESES[Number(clave.slice(5)) - 1]}${clave.slice(0, 4) === actual.slice(0, 4) ? '' : ` de ${clave.slice(0, 4)}`}`;
  return {
    desde: `${mes}-01`,
    hasta: finDeMes(mes),
    etiqueta: etiqueta ?? `en ${nombre(mes)}`,
    // Un mes a medias se compara con el mismo tramo del anterior: contra el mes
    // completo siempre parecería que se gastó menos.
    previo: mes === actual && hoy < finDeMes(mes)
      ? { desde: `${anterior}-01`, hasta: menor(`${anterior}-${hoy.slice(8)}`, finDeMes(anterior)), etiqueta: `a la misma altura de ${nombre(anterior)}` }
      : { desde: `${anterior}-01`, hasta: finDeMes(anterior), etiqueta: `en ${nombre(anterior)}` },
  };
};

const rangoAnio = (anio: number, hoy: string, etiqueta: string): Rango => ({
  desde: `${anio}-01-01`,
  hasta: `${anio}-12-31`,
  etiqueta,
  previo: anio === Number(hoy.slice(0, 4))
    ? { desde: `${anio - 1}-01-01`, hasta: shiftDays(`${anio - 1}${hoy.slice(4)}`, 0), etiqueta: `a la misma altura de ${anio - 1}` }
    : { desde: `${anio - 1}-01-01`, hasta: `${anio - 1}-12-31`, etiqueta: `en ${anio - 1}` },
});

/** Sin año, un mes que todavía no llega es el del año pasado. */
const claveMes = (nombre: string, anio: string | undefined, hoy: string): string => {
  const numero = dos(indiceMes(nombre));
  if (anio) return `${anio}-${numero}`;
  const clave = `${hoy.slice(0, 4)}-${numero}`;
  return clave > hoy.slice(0, 7) ? shiftMonth(clave, -12) : clave;
};

/** Saca las fechas de la frase y devuelve lo que queda. */
const extraerRangos = (norm: string, hoy: string): { rangos: Rango[]; resto: string } => {
  const rangos: Rango[] = [];
  const anioActual = Number(hoy.slice(0, 4));
  let resto = ` ${norm} `
    .replace(/ (?:en )?lo (?:que va|corrido) (del mes|del ano|de) /, (_, tramo: string) => ({ 'del mes': ' este mes ', 'del ano': ' este ano ' })[tramo] ?? ' ')
    .replace(/ hasta (?:ahora|hoy|la fecha|el momento)(?= )/, ' ')
    .replace(new RegExp(` ${MES} de(?:l| el)? ano (?:pasado|anterior)(?= )`), ` $1 de ${anioActual - 1}`)
    .replace(new RegExp(` ${MES} de este ano(?= )`), ` $1 de ${anioActual}`);
  const sacar = (patron: string, armar: (m: RegExpMatchArray) => Rango | null) => {
    for (let vuelta = 0; vuelta < MAX_RANGOS; vuelta += 1) {
      const m = resto.match(new RegExp(` ${patron}(?= )`));
      if (!m || m.index === undefined) return;
      const rango = armar(m);
      if (!rango) return;
      rangos.push(rango);
      resto = `${resto.slice(0, m.index)}${resto.slice(m.index + m[0].length)}`;
    }
  };
  const mesActual = hoy.slice(0, 7);
  const lunes = shiftDays(hoy, -diaSemana(hoy));
  const dia = (iso: string, etiqueta: string): Rango => ({ desde: iso, hasta: iso, etiqueta });
  const PRE = '(?:(?:en|de|del|durante|todo|toda|desde|para|a) )*(?:(?:el|la|los|las) )?';

  sacar(`(?:en |de |desde )?(?:todo (?:el|mi) historial|el historial|desde siempre|toda la vida|desde que (?:empece|uso la app))`, () => ({ desde: '0000-01-01', hasta: '9999-12-31', etiqueta: 'en todo tu historial' }));
  sacar(`${PRE}(\\d{1,2}) (?:al|a|hasta el) (\\d{1,2}) de ${MES}${ANIO}`, (m) => {
    const mes = claveMes(m[3], m[4], hoy);
    const [desde, hasta] = [`${mes}-${dos(Number(m[1]))}`, `${mes}-${dos(Number(m[2]))}`];
    return existe(desde) && existe(hasta) && desde <= hasta ? { desde, hasta, etiqueta: `del ${Number(m[1])} al ${fechaCorta(hasta)}` } : null;
  });
  const diaDicho = (m: RegExpMatchArray): string | null => {
    let iso = `${claveMes(m[2], m[3], hoy)}-${dos(m[1] === 'primero' ? 1 : Number(m[1]))}`;
    if (!m[3] && iso > hoy) iso = `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`;
    return existe(iso) ? iso : null;
  };
  const conAnio = (iso: string): string => `${fechaCorta(iso)}${iso.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${iso.slice(0, 4)}`}`;
  sacar(`desde (?:el )?(?:dia )?(\\d{1,2}|primero) de ${MES}${ANIO}`, (m) => {
    const desde = diaDicho(m);
    return desde ? { desde, hasta: hoy, etiqueta: `desde el ${conAnio(desde)}` } : null;
  });
  sacar(`${PRE}(?:dia )?(\\d{1,2}|primero) de ${MES}${ANIO}`, (m) => {
    const iso = diaDicho(m);
    return iso ? dia(iso, `el ${conAnio(iso)}`) : null;
  });
  const entreMeses = (m: RegExpMatchArray): Rango | null => {
    const hasta = claveMes(m[3], m[4], hoy);
    let desde = m[2] ? claveMes(m[1], m[2], hoy) : `${hasta.slice(0, 4)}-${dos(indiceMes(m[1]))}`;
    if (desde > hasta) desde = shiftMonth(desde, -12);
    return { desde: `${desde}-01`, hasta: finDeMes(hasta), etiqueta: `de ${MESES[Number(desde.slice(5)) - 1]} a ${MESES[Number(hasta.slice(5)) - 1]} de ${hasta.slice(0, 4)}` };
  };
  sacar(`(?:de |desde )${MES}${ANIO} (?:a|hasta) ${MES}${ANIO}`, entreMeses);
  sacar(`entre ${MES}${ANIO} y ${MES}${ANIO}`, entreMeses);
  sacar(`desde (?:el mes de )?${MES}${ANIO}`, (m) => {
    const mes = claveMes(m[1], m[2], hoy);
    return { desde: `${mes}-01`, hasta: hoy, etiqueta: `desde ${MESES[indiceMes(m[1]) - 1]}${mes.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${mes.slice(0, 4)}`}` };
  });
  sacar(`${PRE}(?:mes de )?${MES}${ANIO}`, (m) => rangoMes(claveMes(m[1], m[2], hoy), hoy));
  sacar(`${PRE}(?:ultim[oa]s? )${N} (?:ultim[oa]s )?(dias?|semanas?|mes|meses|anos?)`, (m) => {
    const n = cantidadDe(m[1]);
    if (n < 1) return null;
    if (/^(mes|meses|anos?)$/.test(m[2])) {
      const meses = m[2].startsWith('ano') ? n * 12 : n;
      return { desde: `${shiftMonth(mesActual, 1 - meses)}-01`, hasta: finDeMes(mesActual), etiqueta: `en los últimos ${meses} meses, contando este` };
    }
    const dias = m[2].startsWith('semana') ? n * 7 : n;
    const desde = shiftDays(hoy, 1 - dias);
    return { desde, hasta: hoy, etiqueta: `en los últimos ${dias} días`, previo: { desde: shiftDays(desde, -dias), hasta: shiftDays(desde, -1), etiqueta: `en los ${dias} días anteriores` } };
  });
  sacar(`${PRE}ultim[oa] (semana|mes|ano)`, (m) => {
    if (m[1] === 'ano') return { desde: `${shiftMonth(mesActual, -11)}-01`, hasta: finDeMes(mesActual), etiqueta: 'en los últimos 12 meses, contando este' };
    const dias = m[1] === 'semana' ? 7 : 30;
    const desde = shiftDays(hoy, 1 - dias);
    return { desde, hasta: hoy, etiqueta: `en los últimos ${dias} días`, previo: { desde: shiftDays(desde, -dias), hasta: shiftDays(desde, -1), etiqueta: `en los ${dias} días anteriores` } };
  });
  sacar(`${PRE}mes antepasado`, () => rangoMes(shiftMonth(mesActual, -2), hoy));
  // «este mes y el pasado»: el segundo «mes» se sobreentiende.
  sacar(`(?:en )?este mes (?:y|con|contra|vs|versus|frente) (?:al|el) (?:mes )?(?:pasado|anterior)`, () => {
    rangos.push(rangoMes(mesActual, hoy, 'este mes'));
    return rangoMes(shiftMonth(mesActual, -1), hoy, 'el mes pasado');
  });
  sacar(`${PRE}mes (?:pasado|anterior)`, () => rangoMes(shiftMonth(mesActual, -1), hoy, 'el mes pasado'));
  sacar(`${PRE}(?:este mes|mes actual|mes en curso|presente mes)`, () => rangoMes(mesActual, hoy, 'este mes'));
  sacar(`${PRE}(?:este )?fin de semana( pasado| anterior)?`, (m) => {
    // Entre semana, «el fin de semana» es el que ya pasó.
    const enCurso = diaSemana(hoy) >= 5;
    const sabado = shiftDays(lunes, enCurso && !m[1] ? 5 : -2);
    const domingo = shiftDays(sabado, 1);
    return { desde: sabado, hasta: domingo, etiqueta: `el fin de semana (${fechaCorta(sabado)} y ${fechaCorta(domingo)})`, ...(enCurso && !m[1] ? {} : { previo: { desde: shiftDays(sabado, -7), hasta: shiftDays(domingo, -7), etiqueta: 'el fin de semana anterior' } }) };
  });
  sacar(`${PRE}(?:semana (?:pasada|anterior))`, () => {
    const desde = shiftDays(lunes, -7);
    return { desde, hasta: shiftDays(lunes, -1), etiqueta: `la semana pasada (del ${fechaCorta(desde)} al ${fechaCorta(shiftDays(lunes, -1))})`, previo: { desde: shiftDays(desde, -7), hasta: shiftDays(desde, -1), etiqueta: 'la semana anterior a esa' } };
  });
  sacar(`${PRE}(?:esta semana|semana actual)`, () => ({ desde: lunes, hasta: shiftDays(lunes, 6), etiqueta: 'esta semana', previo: { desde: shiftDays(lunes, -7), hasta: shiftDays(hoy, -7), etiqueta: 'a la misma altura de la semana pasada' } }));
  const quincena = (mes: string, segunda: boolean, nombre: string): Rango => {
    const [desde, hasta] = segunda ? [`${mes}-16`, finDeMes(mes)] : [`${mes}-01`, `${mes}-15`];
    return { desde, hasta, etiqueta: `${nombre} (del ${Number(desde.slice(8))} al ${fechaCorta(hasta)})` };
  };
  const enSegunda = Number(hoy.slice(8)) > 15;
  sacar(`${PRE}esta quincena`, () => quincena(mesActual, enSegunda, 'esta quincena'));
  sacar(`${PRE}(?:quincena (?:pasada|anterior)|ultima quincena)`, () => quincena(enSegunda ? mesActual : shiftMonth(mesActual, -1), !enSegunda, 'la quincena pasada'));
  sacar(`${PRE}(?:este ano|ano actual|lo que va del ano|en lo que va del ano)`, () => rangoAnio(Number(hoy.slice(0, 4)), hoy, 'este año'));
  sacar(`${PRE}ano (?:pasado|anterior)`, () => rangoAnio(Number(hoy.slice(0, 4)) - 1, hoy, 'el año pasado'));
  sacar(`${PRE}(?:ano )?(20\\d\\d)`, (m) => rangoAnio(Number(m[1]), hoy, `en ${m[1]}`));
  // «del mes» y «el 15» van al final: son lo que queda cuando no dijeron nada más preciso.
  sacar(`(?:en el|del|al) mes`, () => rangoMes(mesActual, hoy, 'este mes'));
  sacar(`(?:en el|del|al) ano`, () => rangoAnio(anioActual, hoy, 'este año'));
  sacar(`(?:del|el)(?: dia)? (\\d{1,2})`, (m) => {
    const enEsteMes = `${mesActual}-${dos(Number(m[1]))}`;
    const iso = enEsteMes <= hoy ? enEsteMes : `${shiftMonth(mesActual, -1)}-${dos(Number(m[1]))}`;
    return Number(m[1]) > 0 && existe(iso) ? dia(iso, `el ${fechaCorta(iso)}`) : null;
  });
  sacar(`(?:en |de |el |dia )*(?:antier|anteayer|antes de ayer)`, () => dia(shiftDays(hoy, -2), 'antier'));
  sacar(`(?:en |de |el |dia )*ayer`, () => dia(shiftDays(hoy, -1), 'ayer'));
  sacar(`(?:en |de |el |dia )*hoy`, () => dia(hoy, 'hoy'));
  sacar(`(?:en |de |del )?(?:el |este )(?:dia )?(${DIAS.join('|')})(?: pasado)?`, (m) => {
    const indice = DIAS.indexOf(m[1]);
    const atras = (diaSemana(hoy) - indice + 7) % 7 || 7;
    const iso = shiftDays(hoy, -atras);
    return dia(iso, `el ${DIAS_ESCRITOS[indice]} ${fechaCorta(iso)}`);
  });

  return { rangos: rangos.sort((a, b) => a.desde.localeCompare(b.desde)).slice(-MAX_RANGOS), resto: resto.replace(/\s+/g, ' ').trim() };
};

/** «taxi» y «taxis», «bar» y «bares». */
const mismaPalabra = (a: string, b: string): boolean =>
  a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

const buscarSecuencia = (palabras: readonly string[], nombre: readonly string[]): number => {
  if (nombre.length === 0) return -1;
  for (let i = 0; i + nombre.length <= palabras.length; i += 1) {
    if (nombre.every((parte, j) => mismaPalabra(palabras[i + j], parte))) return i;
  }
  return -1;
};

const palabrasDe = (texto: string): string[] => normalizarNombre(texto).split(' ').filter(Boolean);

const contieneTexto = (descripcion: string, palabras: readonly string[]): boolean => {
  const partes = palabrasDe(descripcion);
  // Los extractos pegan nombres: «MERCADOPAGO» también es «mercado pago».
  const pegado = palabras.join('');
  if (palabras.length > 1 && partes.some((parte) => parte.startsWith(pegado))) return true;
  return palabras.every((palabra) => partes.some((parte) =>
    mismaPalabra(parte, palabra) || (palabra.length >= 4 && parte.startsWith(palabra))));
};

/** El nombre como lo escribió la persona, con sus tildes y la inicial en mayúscula. */
const comoLoEscribio = (original: string, palabras: readonly string[]): string => {
  const escritas = original.split(/\s+/).map((palabra) => palabra.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
  const nombre = palabras.map((palabra) => escritas.find((escrita) => normalizarNombre(escrita) === palabra) ?? palabra).join(' ');
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
};

const categoriaDePalabra = (palabra: string): string | undefined =>
  CATEGORY_KEYWORDS[palabra] ?? CATEGORY_KEYWORDS[palabra.replace(/s$/, '')] ?? CATEGORY_KEYWORDS[palabra.replace(/es$/, '')];

/** Un pedazo de la pregunta («comida con nequi») convertido en condiciones. */
const interpretarTema = (trozo: string, original: string, libro: LibroConsulta): Tema | 'nada' | 'dudoso' => {
  let palabras = trozo.split(' ').filter(Boolean);
  const tema: Tema = { nombre: '', clase: 'texto' };
  const nombres: string[] = [];
  const nombradas = new Set<string>();

  const quitarNombre = (candidatos: readonly { id: string; nombre: string }[]): { nombre: string; ids: string[] } | null => {
    // Primero el nombre más largo: «Mercado Pago» antes que «Mercado».
    const orden = [...candidatos].sort((a, b) => palabrasDe(b.nombre).length - palabrasDe(a.nombre).length);
    for (const candidato of orden) {
      const partes = palabrasDe(candidato.nombre);
      const en = buscarSecuencia(palabras, partes);
      if (en < 0) continue;
      palabras = [...palabras.slice(0, en), ...palabras.slice(en + partes.length)];
      const clave = partes.join(' ');
      return { nombre: candidato.nombre, ids: candidatos.filter((otro) => palabrasDe(otro.nombre).join(' ') === clave).map((otro) => otro.id) };
    }
    return null;
  };

  // Una cuenta «Mercado Pago» gana sobre la categoría «Mercado» por ser más larga.
  const cuentaLarga = quitarNombre(libro.cuentas.filter((cuenta) => palabrasDe(cuenta.nombre).length > 1));
  // «Mercado Pago» es un comercio aunque «Mercado» sea una categoría.
  const seguidas = palabras.filter((palabra) => !RELLENO.has(palabra));
  const esComercio = seguidas.length > 1 && seguidas.length <= MAX_PALABRAS_TEMA
    && buscarSecuencia(palabras, seguidas) >= 0
    && libro.movimientos.some((mov) => contieneTexto(mov.description, seguidas));
  const categoria = esComercio ? null : quitarNombre(libro.categorias);
  let cuenta = cuentaLarga ?? quitarNombre(libro.cuentas);
  if (!cuenta) {
    // «con la Visa» cuando la tarjeta se llama «Visa Bancolombia».
    const m = palabras.join(' ').match(/\b(?:con|desde|tarjeta|cuenta)(?: (?:la|el|mi|de|tarjeta|cuenta))* (\w{3,})/);
    const parecidas = m ? libro.cuentas.filter((otra) => palabrasDe(otra.nombre).includes(m[1])) : [];
    if (m && parecidas.length > 0) {
      cuenta = { nombre: parecidas.length === 1 ? parecidas[0].nombre : comoLoEscribio(original, [m[1]]), ids: parecidas.map((otra) => otra.id) };
      palabras = palabras.filter((palabra) => palabra !== m[1]);
    }
  }
  if (categoria) {
    tema.categorias = categoria.ids;
    tema.clase = 'categoria';
    nombres.push(categoria.nombre);
    nombradas.add('categoria');
  }
  const libres = palabras.filter((palabra) => !RELLENO.has(palabra) && !(nombradas.has('categoria') && palabra === 'categoria')
    && !(cuenta && (palabra === 'tarjeta' || palabra === 'cuenta')));
  if (libres.length > MAX_PALABRAS_TEMA) return 'dudoso';
  // Un número suelto es un monto o algo que no se entendió, nunca un comercio.
  if (libres.some((palabra) => /^\d+$/.test(palabra))) return 'dudoso';
  if (libres.length > 0) {
    const aparece = libro.movimientos.some((mov) => contieneTexto(mov.description, libres));
    const deFabrica = !aparece && !categoria && libres.length === 1 ? categoriaDePalabra(libres[0]) : undefined;
    const propia = deFabrica && deFabrica !== 'ingreso' ? libro.categorias.find((otra) => otra.id === deFabrica) : undefined;
    if (propia) {
      tema.categorias = [propia.id];
      tema.clase = 'categoria';
      tema.enLugarDe = comoLoEscribio(original, libres).toLocaleLowerCase('es-CO');
      nombres.push(propia.nombre);
    } else {
      tema.palabras = libres;
      if (!categoria) tema.clase = 'texto';
      nombres.push(comoLoEscribio(original, libres));
    }
  }
  if (cuenta) {
    tema.cuentas = cuenta.ids;
    if (nombres.length === 0) tema.clase = 'cuenta';
    nombres.push(cuenta.nombre);
  }
  if (nombres.length === 0) return 'nada';
  tema.nombre = nombres.join(' con ');
  return tema;
};

/**
 * Qué está preguntando, o `null` si no es una pregunta por sumas de
 * movimientos. `anterior` es la consulta de la que esto puede ser seguimiento.
 */
export const interpretarConsulta = (
  pregunta: string,
  libro: LibroConsulta,
  hoy: string,
  anterior: ConsultaMovimientos | null = null,
): ConsultaMovimientos | null => {
  const norm = normalizarNombre(pregunta).replace(/^((oye|luki|hola|ok|listo|gracias) )+/, '');
  if (!norm || RE_OTRO_ASUNTO.test(norm)) return null;
  // Dos preguntas en una: se contestan por separado.
  if ((norm.match(/\bcuant[oa]s?\b/g) ?? []).length > 1) return null;

  const esIngreso = RE_INGRESO.test(norm);
  const esGasto = RE_GASTO.test(norm.replace(RE_INGRESO, ' '));
  const nombraGasto = /\bgast\w*/.test(norm);
  if (esIngreso && nombraGasto) return null;
  const completa = (esIngreso || esGasto) && (RE_INTERROGA.test(norm) || pregunta.includes('?')) && !RE_SEGUIMIENTO.test(norm);
  if (!completa && (!anterior || !(RE_SEGUIMIENTO.test(norm) || /^cuant[oa]s? /.test(norm)))) return null;

  const { rangos: dichos, resto } = extraerRangos(norm, hoy);
  const compara = RE_COMPARA.test(norm);
  const pideAnalisis = RE_ANALISIS.test(resto);
  const condicionAparte = RE_CONDICION.test(resto);
  if (!completa && (pideAnalisis || condicionAparte)) return null;

  const temas: Tema[] = [];
  let noReconocido: string | undefined;
  const limpio = resto.replace(new RegExp(RE_ANALISIS.source, 'g'), ' ').replace(new RegExp(RE_CONDICION.source, 'g'), ' ').replace(/\s+/g, ' ').trim();
  // El nombre entero va primero: una categoría puede llamarse «Agua y luz».
  const entero = libro.categorias.some((categoria) => normalizarNombre(categoria.nombre).includes(' y ')
    && buscarSecuencia(limpio.split(' '), palabrasDe(categoria.nombre)) >= 0);
  for (const trozo of entero ? [limpio] : limpio.split(/ (?:y|e|o) /)) {
    const tema = interpretarTema(trozo, pregunta, libro);
    if (tema === 'dudoso') noReconocido = trozo;
    else if (tema !== 'nada') temas.push(tema);
  }
  // «¿cuánto llevo en Nequi?» pregunta por el saldo, no por lo gastado.
  if (completa && /\bllevo\b/.test(norm) && !nombraGasto && temas.some((tema) => tema.clase === 'cuenta')) return null;

  let rangos = dichos;
  if (compara && rangos.length === 1 && rangos[0].desde.slice(0, 7) !== hoy.slice(0, 7)) {
    rangos = [...rangos, rangoMes(hoy.slice(0, 7), hoy, 'este mes')];
  }

  if (!completa && anterior) {
    if (noReconocido) return null;
    // «¿y entonces?» no nombra un comercio: sin «en» ni «con» tiene que existir.
    const inventado = temas.some((tema) => tema.palabras && !libro.movimientos.some((mov) => contieneTexto(mov.description, tema.palabras!)));
    if (inventado && !RE_CON_PREPOSICION.test(norm)) return null;
    const tipo = esIngreso ? 'ingreso' : nombraGasto ? 'gasto' : anterior.tipo;
    if (temas.length === 0 && rangos.length === 0 && tipo === anterior.tipo) return null;
    return {
      tipo,
      // Las categorías de gasto no sirven para buscar ingresos.
      temas: temas.length > 0 ? temas.slice(0, MAX_TEMAS) : tipo === anterior.tipo ? anterior.temas : [],
      rangos: rangos.length > 0 ? rangos : anterior.rangos,
      pideAnalisis: false,
    };
  }

  return {
    tipo: esIngreso ? 'ingreso' : 'gasto',
    temas: temas.slice(0, MAX_TEMAS),
    rangos: rangos.length > 0 ? rangos : [rangoMes(hoy.slice(0, 7), hoy, 'este mes')],
    pideAnalisis: pideAnalisis || condicionAparte || noReconocido !== undefined || temas.length > MAX_TEMAS,
    ...(noReconocido ? { noReconocido } : {}),
    ...(condicionAparte ? { condicionAparte } : {}),
  };
};

/**
 * La consulta que quedó viva después de estos mensajes de la persona. Se
 * recalcula de la conversación para que «¿y el mes pasado?» también funcione al
 * reabrir un chat o cuando la respuesta anterior la dio la IA.
 */
export const consultaPrevia = (textosUsuario: readonly string[], libro: LibroConsulta, hoy: string): ConsultaMovimientos | null =>
  textosUsuario.slice(-6).reduce<ConsultaMovimientos | null>((anterior, texto) => interpretarConsulta(texto, libro, hoy, anterior), null);

const sumar = (movimientos: readonly MovimientoConsultable[]): number => movimientos.reduce((total, mov) => total + mov.amountCop, 0);

const dentroDe = (periodo: Periodo) => (mov: MovimientoConsultable): boolean => mov.occurredOn >= periodo.desde && mov.occurredOn <= periodo.hasta;

export const resolverConsulta = (consulta: ConsultaMovimientos, libro: LibroConsulta, hoy: string): ResultadoConsulta[] => {
  const nombreCategoria = new Map(libro.categorias.map(({ id, nombre }) => [id, nombre] as const));
  const temas: (Tema | null)[] = consulta.temas.length > 0 ? consulta.temas : [null];
  return temas.flatMap((tema) => {
    const delTema = libro.movimientos.filter((mov) => mov.kind === consulta.tipo
      && (!tema?.categorias || tema.categorias.includes(mov.category))
      && (!tema?.cuentas || (mov.cuentaId !== null && tema.cuentas.includes(mov.cuentaId)))
      && (!tema?.palabras || contieneTexto(mov.description, tema.palabras)));
    return consulta.rangos.map((rango): ResultadoConsulta => {
      const filas = delTema.filter(dentroDe(rango));
      // Con movimientos a futuro ya anotados, el tramo no es comparable.
      const comparable = rango.previo && !filas.some((mov) => mov.occurredOn > hoy) ? rango.previo : undefined;
      const previas = comparable ? delTema.filter(dentroDe(comparable)) : [];
      const reparto = new Map<string, number>();
      if (!tema) for (const mov of filas) {
        const nombre = nombreCategoria.get(mov.category) ?? mov.category;
        reparto.set(nombre, (reparto.get(nombre) ?? 0) + mov.amountCop);
      }
      return {
        tema,
        rango,
        totalCop: sumar(filas),
        cantidad: filas.length,
        ...(comparable && previas.length > 0 ? { anterior: { etiqueta: comparable.etiqueta, totalCop: sumar(previas), cantidad: previas.length } } : {}),
        masGrandes: [...filas]
          .sort((a, b) => b.amountCop - a.amountCop || b.occurredOn.localeCompare(a.occurredOn))
          .slice(0, 5)
          .map((mov) => ({ fecha: mov.occurredOn, descripcion: mov.description.trim().slice(0, 60), categoria: nombreCategoria.get(mov.category) ?? mov.category, montoCop: mov.amountCop })),
        porCategoria: [...reparto.entries()].map(([nombre, montoCop]) => ({ nombre, montoCop })).sort((a, b) => b.montoCop - a.montoCop).slice(0, 5),
        historico: { totalCop: sumar(delTema), cantidad: delTema.length },
      };
    });
  });
};

const cuantos = (cantidad: number): string => `${cantidad} ${cantidad === 1 ? 'movimiento' : 'movimientos'}`;
const conTema = (tema: Tema | null): string => (tema ? ` ${tema.clase === 'cuenta' ? 'con' : 'en'} **${tema.nombre}**` : '');

/** La respuesta escrita del motor local. Siempre dice período y cantidad: así se nota si no era lo que preguntaban. */
export const redactarConsulta = (consulta: ConsultaMovimientos, resultados: readonly ResultadoConsulta[]): string => {
  const ingreso = consulta.tipo === 'ingreso';
  const notas = consulta.temas.filter((tema) => tema.enLugarDe)
    .map((tema) => `No vi «${tema.enLugarDe}» en tus descripciones, así que sumé la categoría ${tema.nombre}.`);

  if (resultados.length > 1) {
    const filas = resultados.map(({ tema, rango, totalCop, cantidad }) => {
      const partes = [consulta.temas.length > 1 && tema ? tema.nombre : '', consulta.rangos.length > 1 ? rango.etiqueta : ''].filter(Boolean).join(', ');
      return `• ${partes.charAt(0).toUpperCase()}${partes.slice(1)}: **${formatCop(totalCop)}** (${cuantos(cantidad)})`;
    });
    const comun = `${consulta.temas.length === 1 ? conTema(consulta.temas[0]) : ''}${consulta.rangos.length === 1 ? ` ${consulta.rangos[0].etiqueta}` : ''}`;
    return [`${ingreso ? 'Esto te entró' : 'Esto gastaste'}${comun}:`, ...filas, ...notas].join('\n');
  }

  const [{ tema, rango, totalCop, cantidad, anterior, masGrandes, porCategoria, historico }] = resultados;
  if (cantidad === 0) {
    const resto = tema && historico.cantidad > 0
      ? ` En todo tu historial ${ingreso ? 'te han entrado' : 'van'} **${formatCop(historico.totalCop)}** en ${cuantos(historico.cantidad)}.`
      : '';
    return [`No encontré ${ingreso ? 'ingresos' : 'gastos'}${conTema(tema)} ${rango.etiqueta}.${resto}`, ...notas].join('\n\n');
  }
  const lineas = [`${ingreso ? 'Te entraron' : 'Gastaste'} **${formatCop(totalCop)}**${conTema(tema)} ${rango.etiqueta}, en ${cuantos(cantidad)}.`];
  if (anterior) {
    const diferencia = totalCop - anterior.totalCop;
    lineas.push(diferencia === 0
      ? `Es lo mismo que ${anterior.etiqueta}.`
      : `Son **${formatCop(Math.abs(diferencia))} ${diferencia > 0 ? 'más' : 'menos'}** que ${anterior.etiqueta} (${formatCop(anterior.totalCop)}).`);
  }
  if (!tema && !ingreso && porCategoria.length > 1) {
    lineas.push(`Donde más se fue: ${porCategoria.slice(0, 3).map(({ nombre, montoCop }) => `${nombre} ${formatCop(montoCop)}`).join(', ')}.`);
  } else if (tema && cantidad > 1) {
    const [mayor] = masGrandes;
    lineas.push(`El más grande: ${formatCop(mayor.montoCop)}${mayor.descripcion ? ` en ${mayor.descripcion}` : ''}, el ${fechaCorta(mayor.fecha)}.`);
  }
  return [...lineas, ...notas].join('\n\n');
};
