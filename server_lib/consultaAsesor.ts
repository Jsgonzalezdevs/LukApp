import { consultaPrevia, interpretarConsulta, resolverConsulta, type LibroConsulta, type MovimientoConsultable } from '../src/features/lukapp/lib/consultaMovimientos.ts';
import { CATEGORY_LABELS } from '../src/features/lukapp/types.ts';
import type { DatosPerfilFinanciero, FilaFinanciera } from './perfilAsesor.ts';

/** Con tres temas y tres períodos el detalle desplazaría a los saldos. */
const MAX_CARACTERES_CONSULTA = 1_600;

const cadena = (valor: unknown): string => (typeof valor === 'string' ? valor : '');

const comoOpciones = (filas: readonly FilaFinanciera[]) =>
  filas.map((fila) => ({ id: String(fila.id ?? ''), nombre: cadena(fila.nombre).slice(0, 100) })).filter(({ id, nombre }) => id && nombre);

export const libroDeDatos = (datos: Pick<DatosPerfilFinanciero, 'transacciones' | 'categorias' | 'cajitas'>): LibroConsulta => ({
  movimientos: datos.transacciones
    .map((fila) => ({
      kind: fila.kind,
      amountCop: Math.round(Number(fila.amount_cop)) || 0,
      occurredOn: cadena(fila.occurred_on).slice(0, 10),
      category: cadena(fila.category),
      description: cadena(fila.description).replace(/\s+/g, ' '),
      cuentaId: fila.cuenta_id ? String(fila.cuenta_id) : null,
    }) as MovimientoConsultable)
    .filter((mov) => mov.occurredOn && mov.amountCop > 0),
  categorias: [...Object.entries(CATEGORY_LABELS).map(([id, nombre]) => ({ id, nombre })), ...comoOpciones(datos.categorias)],
  cuentas: comoOpciones(datos.cajitas),
});

/**
 * Las cifras que responden justo lo que preguntaron, sumadas sobre todo el
 * historial. Va aparte del expediente para que ningún recorte se lo lleve.
 * Cadena vacía si la pregunta no era por sumas de movimientos.
 */
export const contextoConsultaIA = (pregunta: string, preguntasPrevias: readonly string[], libro: LibroConsulta, hoy: string): string => {
  const consulta = interpretarConsulta(pregunta, libro, hoy, consultaPrevia(preguntasPrevias, libro, hoy));
  if (!consulta || consulta.condicionAparte) return '';
  const resultados = resolverConsulta(consulta, libro, hoy);
  const armar = (grandes: number, categorias: number) => JSON.stringify(resultados.map(({ tema, rango, totalCop, cantidad, anterior, masGrandes, porCategoria, historico }) => ({
    que: `${consulta.tipo === 'ingreso' ? 'ingresos' : 'gastos'}${tema ? ` en ${tema.nombre}` : ' en total'}`,
    ...(tema?.enLugarDe ? { nota: `«${tema.enLugarDe}» no aparece en sus movimientos; es la suma de la categoría ${tema.nombre}` } : {}),
    periodo: rango.etiqueta,
    desde: rango.desde,
    hasta: rango.hasta,
    totalCop,
    movimientos: cantidad,
    ...(anterior ? { comparacion: anterior } : {}),
    ...(grandes > 0 && masGrandes.length > 0 ? { masGrandes: masGrandes.slice(0, grandes) } : {}),
    ...(categorias > 0 && porCategoria.length > 0 ? { porCategoria: porCategoria.slice(0, categorias) } : {}),
    ...(tema ? { todoSuHistorial: historico } : {}),
  })));
  const detalle = [armar(5, 5), armar(2, 3), armar(0, 0)].find((version) => version.length <= MAX_CARACTERES_CONSULTA) ?? armar(0, 0);
  const vacia = resultados.every(({ cantidad }) => cantidad === 0);
  return `CIFRAS EXACTAS DE ESTA PREGUNTA, ya sumadas sobre todo el historial: ${detalle}
Responde con ellas tal cual, escribe el total y el período en "texto" y no uses los bloques "cifras" ni "barras_categorias" para repetirlas. No las recalcules con el resto del expediente.${vacia ? ' No hubo movimientos que coincidan: dilo así, sin suponer que gastó o recibió algo.' : ''}${consulta.noReconocido ? ` No se identificó «${consulta.noReconocido.slice(0, 80)}» en sus movimientos: aclara que la cifra no está filtrada por eso.` : ''}`;
};
