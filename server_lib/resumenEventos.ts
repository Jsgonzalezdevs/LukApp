/**
 * Los dos resúmenes de la pestaña Auditoría: cuánta gente usa cada app (y con
 * qué versión) y qué falla más.
 *
 * Se calculan aquí, sobre filas ya leídas, porque PostgREST no agrupa. Una
 * vista o una función en SQL obligaría a correr otra migración a mano en
 * Supabase. Con la caducidad de la tabla (30 días la actividad, 90 los fallos)
 * y las ventanas cortas que se piden, son pocas miles de filas.
 */
import { type GrupoApp, GRUPOS_APP, grupoDeCliente } from '../src/lib/clienteApp.ts';

export const RUTA_APERTURA = '/api/registrar-ultimo-acceso';

export interface FilaUso {
  tipo: string;
  usuario_id: string | null;
  dispositivo: string | null;
  version_app: string | null;
  ruta: string | null;
  veces: number;
}

export interface UsoApp {
  grupo: GrupoApp;
  /** Personas distintas que usaron ese tipo de app. Una persona puede contar en varios. */
  personas: number;
  aperturas: number;
  /** Con qué versión se vio a cada persona la última vez, de la más común a la menos. */
  versiones: { version: string; personas: number }[];
}

const numeros = (version: string) => version.split('-')[0]!.split('.').map(Number);

/** Negativo si `a` es más vieja que `b`. */
export const compararVersiones = (a: string, b: string): number => {
  const [x, y] = [numeros(a), numeros(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/** Las filas llegan de la más nueva a la más vieja. */
export const resumirUsoPorApp = (filas: readonly FilaUso[]): UsoApp[] => {
  const grupos = new Map(GRUPOS_APP.map((g) => [g, { personas: new Map<string, string | null>(), aperturas: 0 }]));
  for (const f of filas) {
    const grupo = grupoDeCliente(f.dispositivo);
    if (!grupo) continue;
    const g = grupos.get(grupo)!;
    if (f.tipo === 'actividad' && f.ruta === RUTA_APERTURA) g.aperturas += f.veces;
    if (!f.usuario_id) continue;
    // Vale la versión del evento más nuevo de cada persona. Las «api-…» son
    // del servidor (la app no dijo la suya) y no cuentan.
    const version = f.version_app && !f.version_app.startsWith('api-') ? f.version_app : null;
    const previa = g.personas.get(f.usuario_id);
    if (previa === undefined || (previa === null && version)) g.personas.set(f.usuario_id, version);
  }
  return GRUPOS_APP.map((grupo) => {
    const g = grupos.get(grupo)!;
    const conteo = new Map<string, number>();
    for (const v of g.personas.values()) if (v) conteo.set(v, (conteo.get(v) ?? 0) + 1);
    const versiones = [...conteo]
      .map(([version, personas]) => ({ version, personas }))
      .sort((a, b) => b.personas - a.personas || compararVersiones(b.version, a.version))
      .slice(0, 4);
    return { grupo, personas: g.personas.size, aperturas: g.aperturas, versiones };
  });
};

export interface FilaFallo {
  origen: string;
  accion: string;
  ruta: string | null;
  estado: number | null;
  usuario_id: string | null;
  veces: number;
  creado_en: string;
}

export interface FalloFrecuente {
  origen: string;
  accion: string;
  ruta: string | null;
  /** El código de la vez más reciente. */
  estado: number | null;
  veces: number;
  /** Personas distintas con sesión. Los fallos sin sesión no suman aquí. */
  personas: number;
  ultimo: string;
}

/** Las filas llegan de la más nueva a la más vieja. */
export const resumirFallos = (filas: readonly FilaFallo[], maximo = 6): FalloFrecuente[] => {
  const grupos = new Map<string, FalloFrecuente & { usuarios: Set<string> }>();
  for (const f of filas) {
    const clave = `${f.accion}\n${f.ruta ?? ''}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { origen: f.origen, accion: f.accion, ruta: f.ruta, estado: f.estado, veces: 0, personas: 0, ultimo: f.creado_en, usuarios: new Set() };
      grupos.set(clave, g);
    }
    g.veces += f.veces;
    if (f.usuario_id) g.usuarios.add(f.usuario_id);
  }
  return [...grupos.values()]
    .map(({ usuarios, ...g }) => ({ ...g, personas: usuarios.size }))
    .sort((a, b) => b.veces - a.veces || b.personas - a.personas || b.ultimo.localeCompare(a.ultimo))
    .slice(0, maximo);
};
