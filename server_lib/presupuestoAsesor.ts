/**
 * Groq cuenta tanto el contexto como la respuesta reservada dentro de la cuota
 * de tokens por minuto. El expediente puede crecer sin límite, por eso el
 * Asesor tiene que enviar una muestra útil y predecible, no el JSON completo.
 */
const MARCA_RECORTE = '\n[... detalle omitido para respetar el límite de la IA ...]\n';

export const MAX_CARACTERES_CONTEXTO_ASESOR = 12_000;
export const MAX_CARACTERES_MEMORIA_ASESOR = 1_500;
export const MAX_CARACTERES_MENSAJE_HISTORIAL = 700;
export const MAX_MENSAJES_HISTORIAL_ASESOR = 4;
export const MAX_CARACTERES_PREGUNTA_ASESOR = 2_000;

/** Groq gratis acepta unos 8.000 tokens por minuto contando la respuesta.
 * Con 6.200 una sola pregunta dejaba la cuota al 90 % y la siguiente, dentro
 * del mismo minuto, caía en 429; 5.500 deja aire sin dejar a Luki a ciegas. */
export const PRESUPUESTO_TOKENS_ASESOR = 5_500;
export const MAX_TOKENS_RESPUESTA_ASESOR = 600;
const CARACTERES_POR_TOKEN = 3.2;
const MIN_CARACTERES_CONTEXTO_ASESOR = 2_000;

/**
 * El expediente es lo único que se puede recortar sin perder la pregunta, las
 * reglas o el formato: recibe lo que sobre después de todo lo demás.
 */
export const caracteresContextoDisponibles = (
  caracteresFijos: number,
  maxTokensRespuesta = MAX_TOKENS_RESPUESTA_ASESOR,
): number => {
  const libres = Math.floor((PRESUPUESTO_TOKENS_ASESOR - maxTokensRespuesta) * CARACTERES_POR_TOKEN) - caracteresFijos;
  return Math.max(MIN_CARACTERES_CONTEXTO_ASESOR, Math.min(MAX_CARACTERES_CONTEXTO_ASESOR, libres));
};

/**
 * Mantiene ambos extremos porque los resúmenes financieros suelen abrir con
 * totales y cerrar con movimientos, deudas o metas recientes.
 */
export const recortarConMuestras = (texto: string, maxCaracteres: number): string => {
  if (texto.length <= maxCaracteres) return texto;
  if (maxCaracteres <= MARCA_RECORTE.length) return texto.slice(0, maxCaracteres);

  const disponibles = maxCaracteres - MARCA_RECORTE.length;
  const desdeInicio = Math.ceil(disponibles / 2);
  const desdeFinal = disponibles - desdeInicio;
  return `${texto.slice(0, desdeInicio)}${MARCA_RECORTE}${texto.slice(-desdeFinal)}`;
};

export interface MensajeHistorialAcotado {
  role: 'assistant' | 'user';
  content: string;
}

/** Reduce historial conversacional sin alterar quién dijo cada mensaje. */
export const acotarHistorialAsesor = (
  historial: Array<{ role?: string; content?: string; text?: string }>,
): MensajeHistorialAcotado[] => historial
  .slice(-MAX_MENSAJES_HISTORIAL_ASESOR)
  .map((mensaje) => ({
    role: mensaje.role === 'bot' || mensaje.role === 'assistant' ? 'assistant' as const : 'user' as const,
    content: recortarConMuestras(String(mensaje.text || mensaje.content || ''), MAX_CARACTERES_MENSAJE_HISTORIAL),
  }))
  .filter((mensaje) => Boolean(mensaje.content.trim()));

/**
 * Muestra representativa del expediente: las series largas se quedan con sus
 * extremos (lo más viejo y lo más reciente) en vez de cortarse a ciegas en
 * mitad del JSON, que es lo que hace `recortarConMuestras` sobre el texto.
 */
export const compactarParaIA = (valor: unknown, profundidad = 0): unknown => {
  if (profundidad > 5) return '[detalle omitido]';
  if (typeof valor === 'string') return valor.slice(0, 500);
  if (Array.isArray(valor)) {
    const muestra = valor.length > 16 ? [...valor.slice(0, 8), ...valor.slice(-8)] : valor;
    return muestra.map((item) => compactarParaIA(item, profundidad + 1));
  }
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>)
        .slice(0, 60)
        .map(([clave, item]) => [clave, compactarParaIA(item, profundidad + 1)]),
    );
  }
  return valor;
};

type Seccion = [clave: string, valor: unknown];

const esRegistro = (valor: unknown): valor is Record<string, unknown> =>
  Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);

/** Los campos vacíos cuestan tokens y no dicen nada. */
const sinVacios = (valor: unknown): unknown => {
  if (typeof valor === 'string') return valor.slice(0, 180);
  if (Array.isArray(valor)) return valor.map(sinVacios);
  if (!esRegistro(valor)) return valor;
  return Object.fromEntries(Object.entries(valor)
    .filter(([, item]) => item !== null && item !== undefined && item !== '' && item !== false)
    .map(([clave, item]) => [clave, sinVacios(item)]));
};

/**
 * La sección entera o, si no cabe, menos elementos de sus listas. Las listas
 * vienen con lo más importante primero, así que se quita del final.
 */
const ajustarSeccion = (valor: unknown, maxCaracteres: number): unknown => {
  const mide = (item: unknown): boolean => JSON.stringify(item).length <= maxCaracteres;
  if (mide(valor)) return valor;
  const recortar = (item: unknown, tope: number): unknown => {
    if (Array.isArray(item)) return item.slice(0, tope).map((fila) => recortar(fila, tope));
    return esRegistro(item) ? Object.fromEntries(Object.entries(item).map(([clave, hijo]) => [clave, recortar(hijo, tope)])) : item;
  };
  // Búsqueda binaria: cuantos más elementos, más largo queda siempre.
  let [cabe, noCabe] = [0, 200];
  while (noCabe - cabe > 1) {
    const medio = Math.floor((cabe + noCabe) / 2);
    if (mide(recortar(valor, medio))) cabe = medio;
    else noCabe = medio;
  }
  return cabe > 0 ? recortar(valor, cabe) : undefined;
};

/**
 * El expediente en orden de importancia hasta llenar el espacio. Antes se
 * cortaba el JSON por la mitad: con documentos de referencia desaparecía el
 * gasto por categoría del mes y quedaban, en cambio, los movimientos más viejos.
 */
export const armarExpediente = (perfil: Record<string, unknown>, maxCaracteres: number): string => {
  const historial = esRegistro(perfil.historialCompleto) ? perfil.historialCompleto : {};
  const porMes = Array.isArray(historial.porMes) ? [...historial.porMes].reverse() : [];
  const categoriasPorMes = esRegistro(historial.gastosPorCategoriaPorMes)
    ? Object.entries(historial.gastosPorCategoriaPorMes).sort(([a], [b]) => b.localeCompare(a))
    : [];
  const cuentas = Array.isArray(perfil.cuentas) ? perfil.cuentas.filter((cuenta) => !esRegistro(cuenta) || !cuenta.archivada) : [];
  // Estas cuatro no pueden faltar: cada una tiene su parte reservada para que
  // una muy larga no deje por fuera a las demás.
  const esenciales: Seccion[] = [
    ['saldosHoy', perfil.saldosHoy],
    ['presupuestos', perfil.presupuestos],
    ['gastosPorCategoriaDelMes', categoriasPorMes.length > 0 ? { mes: categoriasPorMes[0][0], categorias: categoriasPorMes[0][1] } : undefined],
    ['porMes', porMes.slice(0, 12)],
  ];
  const demas: Seccion[] = [
    ['metas', perfil.metas],
    ['recurrentes', perfil.recurrentes],
    ['gastosPorCategoriaMesesAnteriores', Object.fromEntries(categoriasPorMes.slice(1))],
    ['cuentas', cuentas.map((cuenta) => (esRegistro(cuenta) ? { ...cuenta, id: null } : cuenta))],
    ['panoramaHistorico', perfil.panoramaHistorico],
    ['cobertura', perfil.cobertura],
    ['gastosPorCategoriaHistorico', historial.gastosPorCategoria],
    ['gastosPorCuentaHistorico', historial.gastosPorCuenta],
    ['ultimosMovimientos', Array.isArray(perfil.actividadDetalladaReciente) ? perfil.actividadDetalladaReciente.slice(0, 40) : undefined],
    ['ultimosMovimientosDeCuentas', Array.isArray(perfil.movimientosDeCuentasRecientes) ? perfil.movimientosDeCuentasRecientes.slice(0, 15) : undefined],
  ];
  const partes: string[] = [];
  let libres = maxCaracteres - 2;
  const agregar = ([clave, crudo]: Seccion, tope: number) => {
    const valor = sinVacios(crudo);
    if (valor === undefined || valor === null || (Array.isArray(valor) && valor.length === 0) || (esRegistro(valor) && Object.keys(valor).length === 0)) return;
    const prefijo = `${JSON.stringify(clave)}:`;
    const ajustado = ajustarSeccion(valor, Math.min(tope, libres) - prefijo.length - 1);
    if (ajustado === undefined) return;
    const parte = `${prefijo}${JSON.stringify(ajustado)}`;
    partes.push(parte);
    libres -= parte.length + 1;
  };
  esenciales.forEach((seccion, indice) => agregar(seccion, Math.floor(libres / (esenciales.length - indice))));
  demas.forEach((seccion) => agregar(seccion, libres));
  return `{${partes.join(',')}}`;
};

/** El análisis "Para ti" mandaba el perfil entero: ~7.000 tokens por apertura. */
export const MAX_CARACTERES_PERFIL_INSIGHTS = 6_000;

/**
 * Las recomendaciones de Inicio se pedían de nuevo con cada movimiento
 * registrado, porque la huella del perfil cambia con cualquier gasto. Un
 * análisis de hace pocas horas sigue sirviendo; solo el botón de refrescar
 * fuerza uno nuevo antes de tiempo.
 */
export const HORAS_VIGENCIA_INSIGHTS = 6;

export const insightsSiguenVigentes = (
  generadoEn: string | null | undefined,
  ahoraMs: number,
  horas = HORAS_VIGENCIA_INSIGHTS,
): boolean => {
  if (!generadoEn) return false;
  const generadoMs = Date.parse(generadoEn);
  if (!Number.isFinite(generadoMs) || generadoMs > ahoraMs) return false;
  return ahoraMs - generadoMs < horas * 3_600_000;
};
