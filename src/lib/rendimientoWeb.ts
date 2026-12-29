/**
 * Rendimiento real de la web, medido en el teléfono de quien la abre.
 *
 * Aquí viven los nombres, los umbrales y las reglas que comparten las tres
 * partes: el navegador que mide, la función del borde que guarda y el servidor
 * que resume para el superadmin. Sin dependencias, para que las tres lean
 * exactamente lo mismo y un número no signifique una cosa al medirlo y otra al
 * mostrarlo.
 */

/**
 * LCP: cuánto tarda en verse lo principal. CLS: cuánto salta la página.
 * INP: cuánto tarda en responder a un toque. FCP y TTFB ayudan a explicar un
 * LCP malo (¿tardó el servidor o tardó el teléfono?). JS: kilobytes
 * comprimidos de JavaScript que bajaron antes de terminar de cargar.
 */
export const METRICAS_WEB = ['LCP', 'CLS', 'INP', 'FCP', 'TTFB', 'JS'] as const;
export type MetricaWeb = (typeof METRICAS_WEB)[number];

/**
 * Los mismos cortes que usa Google en Core Web Vitals, evaluados en el p75.
 * JS no tiene corte oficial y no se le inventa uno: se muestra el número.
 * Un test compara estos valores con los de `web-vitals` para que no se separen.
 */
export const UMBRALES: Record<Exclude<MetricaWeb, 'JS'>, readonly [number, number]> = {
  LCP: [2500, 4000],
  CLS: [0.1, 0.25],
  INP: [200, 500],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

export type Calificacion = 'buena' | 'mejorable' | 'mala';

export const calificar = (metrica: MetricaWeb, valor: number): Calificacion | null => {
  if (metrica === 'JS') return null;
  const [bueno, malo] = UMBRALES[metrica];
  if (valor <= bueno) return 'buena';
  return valor <= malo ? 'mejorable' : 'mala';
};

/** Qué parte del sitio se midió. Superadmin y estadísticas no se miden: son de uso interno. */
export const SUPERFICIES = ['portada', 'app', 'blog'] as const;
export type Superficie = (typeof SUPERFICIES)[number];

export const NAVEGACIONES = ['navigate', 'reload', 'back-forward', 'back-forward-cache', 'prerender', 'restore'] as const;
export type Navegacion = (typeof NAVEGACIONES)[number];

/** `navigator.connection.effectiveType`. Solo Chrome lo da; en Safari queda vacío. */
export const CONEXIONES = ['slow-2g', '2g', '3g', '4g'] as const;
export type Conexion = (typeof CONEXIONES)[number];

export const DISPOSITIVOS_RENDIMIENTO = ['movil', 'tablet', 'escritorio'] as const;
export type DispositivoRendimiento = (typeof DISPOSITIVOS_RENDIMIENTO)[number];

/**
 * Por encima de esto no es una medida: es un reloj roto o alguien escribiendo
 * a mano contra la función. Coinciden con los CHECK de la tabla.
 */
const TECHO: Record<MetricaWeb, number> = {
  LCP: 120_000,
  FCP: 120_000,
  TTFB: 120_000,
  INP: 60_000,
  CLS: 50,
  JS: 50_000,
};

export const MAX_MUESTRAS_POR_ENVIO = METRICAS_WEB.length;

/** Milisegundos enteros; CLS con cuatro decimales; JS en KB con uno. */
export const redondearValor = (metrica: MetricaWeb, valor: number): number => {
  if (metrica === 'CLS') return Math.round(valor * 10_000) / 10_000;
  if (metrica === 'JS') return Math.round(valor * 10) / 10;
  return Math.round(valor);
};

export interface MuestraWeb {
  metrica: MetricaWeb;
  valor: number;
  navegacion: Navegacion | null;
}

/**
 * Lo que manda el navegador. `vista` es un número al azar que vive lo que dura
 * la pestaña abierta: sirve para juntar las métricas de una misma carga y no
 * se guarda en el teléfono ni se cruza con la cuenta de nadie.
 */
export interface EnvioRendimiento {
  vista: string;
  superficie: Superficie;
  version: string;
  conexion: Conexion | null;
  instalada: boolean;
  muestras: MuestraWeb[];
}

const esDe = <T extends string>(lista: readonly T[], valor: unknown): valor is T =>
  typeof valor === 'string' && (lista as readonly string[]).includes(valor);

const registro = (valor: unknown): Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};

export const VISTA_VALIDA = /^[a-z0-9]{8,32}$/;
export const VERSION_VALIDA = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/**
 * Valida lo que llega de internet antes de que toque la base. Un envío con
 * cualquier campo raro se descarta entero: es más barato perder una medida que
 * guardar una inventada. Si una métrica llega dos veces, gana la última.
 */
export const limpiarEnvio = (cuerpo: unknown): EnvioRendimiento | null => {
  const datos = registro(cuerpo);
  if (typeof datos.vista !== 'string' || !VISTA_VALIDA.test(datos.vista)) return null;
  if (!esDe(SUPERFICIES, datos.superficie)) return null;
  if (typeof datos.version !== 'string' || !VERSION_VALIDA.test(datos.version)) return null;
  if (!Array.isArray(datos.muestras) || datos.muestras.length === 0 || datos.muestras.length > MAX_MUESTRAS_POR_ENVIO) return null;

  const porMetrica = new Map<MetricaWeb, MuestraWeb>();
  for (const cruda of datos.muestras) {
    const muestra = registro(cruda);
    if (!esDe(METRICAS_WEB, muestra.metrica)) return null;
    const valor = muestra.valor;
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 || valor > TECHO[muestra.metrica]) return null;
    const navegacionCruda = muestra.navegacion ?? null;
    if (navegacionCruda !== null && !esDe(NAVEGACIONES, navegacionCruda)) return null;
    const navegacion = navegacionCruda as Navegacion | null;
    porMetrica.set(muestra.metrica, {
      metrica: muestra.metrica,
      valor: redondearValor(muestra.metrica, valor),
      navegacion,
    });
  }

  return {
    vista: datos.vista,
    superficie: datos.superficie,
    version: datos.version,
    conexion: esDe(CONEXIONES, datos.conexion) ? datos.conexion : null,
    instalada: datos.instalada === true,
    muestras: [...porMetrica.values()],
  };
};

// ---------------------------------------------------------------------------
// Resumen para el superadmin

/** Una fila de `rendimiento_web`, con solo lo que el resumen necesita. */
export interface FilaRendimientoWeb {
  vista: string;
  metrica: string;
  valor: number;
  superficie: string;
  dispositivo: string;
  version: string;
  creado_en?: string;
}

export interface EstadisticaMetrica {
  p75: number;
  mediana: number;
  muestras: number;
  buenas: number;
  mejorables: number;
  malas: number;
}

export type MetricasP75 = Record<MetricaWeb, number | null>;

export interface GrupoRendimiento {
  /** Cargas de página distintas que mandaron al menos una métrica. */
  vistas: number;
  metricas: Record<MetricaWeb, EstadisticaMetrica | null>;
  porSuperficie: Array<{ superficie: string; vistas: number; p75: MetricasP75 }>;
  porVersion: Array<{ version: string; vistas: number; p75: MetricasP75 }>;
}

export const GRUPOS_DISPOSITIVO = ['movil', 'escritorio', 'tablet', 'todos'] as const;
export type GrupoDispositivo = (typeof GRUPOS_DISPOSITIVO)[number];

export interface ResumenRendimientoWeb {
  porDispositivo: Record<GrupoDispositivo, GrupoRendimiento>;
}

/**
 * Percentil por rango más cercano sobre valores ya ordenados: devuelve un
 * valor que de verdad ocurrió, que es lo que se espera leer en el panel.
 */
export const percentil = (ordenados: readonly number[], p: number): number | null => {
  if (ordenados.length === 0) return null;
  const indice = Math.min(ordenados.length - 1, Math.max(0, Math.ceil((p / 100) * ordenados.length) - 1));
  return ordenados[indice];
};

const estadistica = (metrica: MetricaWeb, valores: number[]): EstadisticaMetrica | null => {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const cuenta = { buenas: 0, mejorables: 0, malas: 0 };
  for (const valor of ordenados) {
    const nota = calificar(metrica, valor);
    if (nota === 'buena') cuenta.buenas += 1;
    else if (nota === 'mejorable') cuenta.mejorables += 1;
    else if (nota === 'mala') cuenta.malas += 1;
  }
  return {
    p75: redondearValor(metrica, percentil(ordenados, 75)!),
    mediana: redondearValor(metrica, percentil(ordenados, 50)!),
    muestras: ordenados.length,
    ...cuenta,
  };
};

interface Vista {
  superficie: string;
  dispositivo: string;
  version: string;
  valores: Partial<Record<MetricaWeb, number>>;
}

const p75DeVistas = (vistas: Vista[]): MetricasP75 => {
  const resultado = {} as MetricasP75;
  for (const metrica of METRICAS_WEB) {
    const valores = vistas.map((v) => v.valores[metrica]).filter((v): v is number => v !== undefined);
    resultado[metrica] = estadistica(metrica, valores)?.p75 ?? null;
  }
  return resultado;
};

const compararVersiones = (a: string, b: string): number => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0);
  }
  return 0;
};

const agrupar = (vistas: Vista[], limiteVersiones: number): GrupoRendimiento => {
  const metricas = {} as Record<MetricaWeb, EstadisticaMetrica | null>;
  for (const metrica of METRICAS_WEB) {
    metricas[metrica] = estadistica(
      metrica,
      vistas.map((v) => v.valores[metrica]).filter((v): v is number => v !== undefined),
    );
  }

  const porClave = (clave: (v: Vista) => string) => {
    const mapa = new Map<string, Vista[]>();
    for (const vista of vistas) {
      const k = clave(vista);
      mapa.set(k, [...(mapa.get(k) ?? []), vista]);
    }
    return mapa;
  };

  const porSuperficie = [...porClave((v) => v.superficie)]
    .map(([superficie, grupo]) => ({ superficie, vistas: grupo.length, p75: p75DeVistas(grupo) }))
    .sort((a, b) => b.vistas - a.vistas);

  // Las más nuevas primero: es la tabla para comparar antes y después de
  // optimizar, y lo que importa es cómo quedó la última versión.
  const porVersion = [...porClave((v) => v.version)]
    .sort(([a], [b]) => compararVersiones(a, b))
    .slice(0, limiteVersiones)
    .map(([version, grupo]) => ({ version, vistas: grupo.length, p75: p75DeVistas(grupo) }));

  return { vistas: vistas.length, metricas, porSuperficie, porVersion };
};

/**
 * Antes de esta versión, si el código salía de la copia guardada en el aparato
 * se anotaba su tamaño sin comprimir como si se hubiera descargado (977 KB en
 * vez de 300). Esas medidas no se pueden separar de las buenas: no se cuentan.
 */
const JS_CONFIABLE_DESDE = '12.20.4';

/**
 * Junta las filas por carga de página y resume. Una misma carga puede mandar
 * CLS o INP dos veces (si la persona sale y vuelve a la pestaña): las dos
 * crecen con el tiempo, así que se queda la mayor, que es la definitiva.
 */
export const resumirRendimientoWeb = (filas: readonly FilaRendimientoWeb[], limiteVersiones = 8): ResumenRendimientoWeb => {
  const vistas = new Map<string, Vista>();
  for (const fila of filas) {
    if (!esDe(METRICAS_WEB, fila.metrica) || !Number.isFinite(fila.valor)) continue;
    if (fila.metrica === 'JS' && compararVersiones(fila.version, JS_CONFIABLE_DESDE) > 0) continue;
    let vista = vistas.get(fila.vista);
    if (!vista) {
      vista = { superficie: fila.superficie, dispositivo: fila.dispositivo, version: fila.version, valores: {} };
      vistas.set(fila.vista, vista);
    }
    const previo = vista.valores[fila.metrica];
    vista.valores[fila.metrica] = previo === undefined ? fila.valor : Math.max(previo, fila.valor);
  }

  const todas = [...vistas.values()];
  const porDispositivo = {} as Record<GrupoDispositivo, GrupoRendimiento>;
  for (const grupo of GRUPOS_DISPOSITIVO) {
    porDispositivo[grupo] = agrupar(grupo === 'todos' ? todas : todas.filter((v) => v.dispositivo === grupo), limiteVersiones);
  }
  return { porDispositivo };
};
