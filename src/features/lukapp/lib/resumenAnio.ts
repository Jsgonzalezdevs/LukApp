import type { CategoriaClave, Transaction } from '../types';
import type { CategorySlice, MonthTotals } from './aggregate';
import { byCategory, monthTotals } from './aggregate';
import type { PuntoMensual } from './tendencias';
import { serieMensual } from './tendencias';
import { formatCop } from './formatCop';

/**
 * "Tu año en LukApp": el resumen anual contado como historia, al estilo de
 * Spotify Wrapped.
 *
 * Misma regla que `resumenMes.ts`: todo se CALCULA, nada se redacta con un
 * modelo. Las frases son plantillas fijas que se eligen con una cuenta, para
 * que la misma historia dé el mismo resumen siempre. Y las tarjetas que no
 * tienen con qué llenarse se omiten en vez de salir en cero.
 */

export type PersonalidadClave = 'ahorrador' | 'explorador' | 'fiel' | 'equilibrista' | 'intenso';

export interface Personalidad {
  clave: PersonalidadClave;
  nombre: string;
  descripcion: string;
}

export interface MesDestacado {
  /** 'YYYY-MM'. */
  mes: string;
  cop: number;
}

export type TarjetaAnual =
  | { tipo: 'intro'; anio: number }
  | { tipo: 'movimientos'; total: number; diasActivos: number; diasDelAnio: number }
  | { tipo: 'totales'; totals: MonthTotals }
  | { tipo: 'topCategorias'; slices: readonly CategorySlice[] }
  | { tipo: 'meses'; serie: readonly PuntoMensual[]; masCaro: MesDestacado; masTranquilo: MesDestacado | null }
  | { tipo: 'gastoMasGrande'; tx: Transaction }
  | { tipo: 'diaFavorito'; dia: string; cop: number; pct: number }
  | { tipo: 'racha'; dias: number }
  | { tipo: 'personalidad'; personalidad: Personalidad }
  | { tipo: 'cierre'; anio: number; totals: MonthTotals; categoriaTop: CategoriaClave | null; personalidad: Personalidad };

const DIAS_SEMANA = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

export const esBisiesto = (anio: number): boolean =>
  (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;

/** Días del año ya vividos hasta `hoy` ('YYYY-MM-DD'), o el año entero si ya pasó. */
const diasTranscurridosDelAnio = (anio: number, hoy: string): number => {
  const total = esBisiesto(anio) ? 366 : 365;
  const anioHoy = Number(hoy.slice(0, 4));
  if (anio < anioHoy) return total;
  if (anio > anioHoy) return 0;
  const inicio = Date.UTC(anio, 0, 1);
  const [y, m, d] = hoy.split('-').map(Number);
  return Math.min(total, Math.round((Date.UTC(y, m - 1, d) - inicio) / 86_400_000) + 1);
};

/**
 * Qué año se puede ver hoy, o null si todavía no es temporada.
 *
 * Como el de Spotify, el resumen anual tiene temporada: abre el 1 de
 * diciembre (el año ya está casi completo) y se queda hasta el último día de
 * febrero del año siguiente, para quien llegue tarde. Fuera de eso no aparece,
 * porque un "tu año" en julio sería medio año disfrazado.
 */
export const anioDelResumen = (hoy: string): number | null => {
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  if (mes === 12) return anio;
  if (mes <= 2) return anio - 1;
  return null;
};

export const delAnio = (transacciones: readonly Transaction[], anio: number): Transaction[] => {
  const prefijo = `${anio}-`;
  return transacciones.filter((tx) => tx.occurredOn.startsWith(prefijo));
};

/** Día de la semana (0 = domingo) de una fecha 'YYYY-MM-DD', sin zona horaria. */
const diaSemana = (fecha: string): number => {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const ordinalDelAnio = (fecha: string): number => {
  const [y, m, d] = fecha.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000) + 1;
};

/**
 * La "personalidad financiera" del año. Reglas fijas, en orden: la primera que
 * aplica gana, así el resultado se puede explicar con una frase.
 */
export const personalidadDelAnio = (
  totals: MonthTotals,
  gastos: readonly CategorySlice[],
): Personalidad => {
  if (totals.tasaAhorro !== null && totals.tasaAhorro >= 20) {
    return {
      clave: 'ahorrador',
      nombre: 'El Ahorrador',
      descripcion: `Guardaste el ${totals.tasaAhorro}% de lo que entró. Tu yo del futuro te lo agradece.`,
    };
  }
  if (totals.ingresos > 0 && totals.balance < 0) {
    return {
      clave: 'intenso',
      nombre: 'El Intenso',
      descripcion: 'Viviste el año a fondo: salió más de lo que entró. El próximo, a cuidar la billetera.',
    };
  }
  const top = gastos[0];
  if (top && top.pct >= 40) {
    return {
      clave: 'fiel',
      nombre: 'El Fiel',
      descripcion: `Casi la mitad de tu plata fue para lo mismo (${top.pct}%). Sabes lo que te gusta.`,
    };
  }
  if (gastos.length >= 8) {
    return {
      clave: 'explorador',
      nombre: 'El Explorador',
      descripcion: `Repartiste tus gastos en ${gastos.length} categorías distintas. Nada te queda chiquito.`,
    };
  }
  return {
    clave: 'equilibrista',
    nombre: 'El Equilibrista',
    descripcion: 'Ni muy muy, ni tan tan: tus cuentas se mantuvieron en balance todo el año.',
  };
};

export const resumenDelAnio = (
  transacciones: readonly Transaction[],
  anio: number,
  hoy: string,
): readonly TarjetaAnual[] => {
  const tx = delAnio(transacciones, anio);
  const totals = monthTotals(tx);
  const gastos = tx.filter((t) => t.kind === 'gasto');
  const porCategoria = byCategory(tx, 'gasto');
  const tarjetas: TarjetaAnual[] = [{ tipo: 'intro', anio }];

  const diasDelAnio = diasTranscurridosDelAnio(anio, hoy);
  const diasActivos = new Set(tx.map((t) => t.occurredOn)).size;
  if (tx.length > 0) {
    tarjetas.push({ tipo: 'movimientos', total: tx.length, diasActivos, diasDelAnio });
  }

  tarjetas.push({ tipo: 'totales', totals });

  if (porCategoria.length > 0) {
    tarjetas.push({ tipo: 'topCategorias', slices: porCategoria.slice(0, 5) });
  }

  const meses = Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`);
  const serie = serieMensual(tx, meses);
  const conGasto = serie.filter((p) => p.gastos > 0);
  if (conGasto.length > 0) {
    const masCaro = conGasto.reduce((a, b) => (b.gastos > a.gastos ? b : a));
    const masTranquiloPunto = conGasto.length >= 2 ? conGasto.reduce((a, b) => (b.gastos < a.gastos ? b : a)) : null;
    tarjetas.push({
      tipo: 'meses',
      serie,
      masCaro: { mes: masCaro.month, cop: masCaro.gastos },
      masTranquilo: masTranquiloPunto ? { mes: masTranquiloPunto.month, cop: masTranquiloPunto.gastos } : null,
    });
  }

  if (gastos.length > 0) {
    tarjetas.push({ tipo: 'gastoMasGrande', tx: gastos.reduce((a, b) => (b.amountCop > a.amountCop ? b : a)) });

    const porDia = new Array<number>(7).fill(0);
    for (const g of gastos) porDia[diaSemana(g.occurredOn)] += g.amountCop;
    const mejor = porDia.reduce((iMax, v, i) => (v > porDia[iMax] ? i : iMax), 0);
    tarjetas.push({
      tipo: 'diaFavorito',
      dia: DIAS_SEMANA[mejor],
      cop: porDia[mejor],
      pct: Math.round((porDia[mejor] / totals.gastos) * 1000) / 10,
    });
  }

  if (diasDelAnio > 0) {
    const diasConGasto = new Set(gastos.map((g) => ordinalDelAnio(g.occurredOn)));
    let racha = 0;
    let mejorRacha = 0;
    for (let dia = 1; dia <= diasDelAnio; dia++) {
      racha = diasConGasto.has(dia) ? 0 : racha + 1;
      mejorRacha = Math.max(mejorRacha, racha);
    }
    if (gastos.length > 0) tarjetas.push({ tipo: 'racha', dias: mejorRacha });
  }

  const personalidad = personalidadDelAnio(totals, porCategoria);
  if (tx.length > 0) tarjetas.push({ tipo: 'personalidad', personalidad });

  tarjetas.push({
    tipo: 'cierre',
    anio,
    totals,
    categoriaTop: porCategoria[0]?.category ?? null,
    personalidad,
  });

  return tarjetas;
};

/** El año en pocas líneas, para "Compartir". */
export const textoAnualParaCompartir = (
  tarjetas: readonly TarjetaAnual[],
  nombreDe: (categoria: CategoriaClave) => string,
): string => {
  const cierre = tarjetas.find((t): t is Extract<TarjetaAnual, { tipo: 'cierre' }> => t.tipo === 'cierre');
  if (!cierre) return 'Mi año en LukApp';
  const lineas = [`Mi ${cierre.anio} en LukApp ✨`];
  lineas.push(`Soy ${cierre.personalidad.nombre}`);
  lineas.push(`Balance del año: ${formatCop(cierre.totals.balance)}`);
  if (cierre.totals.tasaAhorro !== null) lineas.push(`Ahorré el ${cierre.totals.tasaAhorro}%`);
  if (cierre.categoriaTop) lineas.push(`Mi categoría del año: ${nombreDe(cierre.categoriaTop)}`);
  return lineas.join('\n');
};
