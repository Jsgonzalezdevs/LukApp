/**
 * Formas de datos del panel de superadmin, tal como llegan de la API.
 */
export interface Perfil {
  id: string;
  email: string;
  /** El apodo público. */
  usuario: string | null;
  /** Nombre real: el que escribió o, si no, el de Google. */
  nombre?: string | null;
  telefono?: string | null;
  rol: 'admin' | 'usuario';
  rol_personalizado_id: string | null;
  created_at: string;
  ultimo_acceso_at: string | null;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  adminEmail: string;
  action: string;
  targetUser?: string;
  details?: string;
}

export interface PeticionIA {
  id: string;
  timestamp: string;
  usuarioEmail: string;
  proveedor: string;
  modelo: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  duracionMs: number;
  exito: boolean;
  motivo?: string;
  promptText?: string;
  respuestaTexto?: string;
}

export interface MetricasIAResponse {
  fecha: string;
  proveedor: string;
  modelo: string;
  hayIA: boolean;
  tokensHoy: number;
  limiteTokensDiariosReferencia: number | null;
  llamadasHoy: number;
  llamadasExitosas: number;
  llamadasFallback: number;
  limiteTokensProveedorMinuto: number | null;
  tokensProveedorRestantesMinuto: number | null;
  limiteSolicitudesProveedorDia: number | null;
  solicitudesProveedorRestantesDia: number | null;
  porcentajeCapacidadTokens: number | null;
  cuotaProveedorObservadaEn: string | null;
  latenciaPromedioMs: number;
  costoEstimadoCop: number;
  origenMetricas: 'supabase' | 'memoria';
  diagnosticoTelemetria: string | null;
  peticionesRecientes: PeticionIA[];
  consumoPorUsuario: Array<{ usuarioEmail: string; consultas: number; exitosas: number; locales: number; tokens: number }>;
  /** null si no se pudieron contar. */
  valoraciones: { dias: number; utiles: number; noUtiles: number; motivos: Array<{ clave: string; etiqueta: string; veces: number }> } | null;
}

export type TabSuperadmin = 'resumen' | 'usuarios' | 'roles' | 'facturacion' | 'ia-tokens' | 'visitantes' | 'rendimiento' | 'auditoria' | 'legal';

/** Un rol personalizado con sus permisos, tal como lo devuelve /api/roles. */
export interface RolPersonalizado {
  id: string;
  nombre: string;
  descripcion: string | null;
  permisos: string[];
}

export interface PermisoCatalogo {
  clave: string;
  descripcion: string;
}

export interface BarraItem {
  id: string;
  etiqueta: string;
  subetiqueta?: string;
  valor: number;
  secundario?: number;
}

/** dist/rendimiento-build.json: lo escribe scripts/rendimiento/pesoInicial.ts en cada build. */
export interface PesoArchivoBuild {
  archivo: string;
  bytes: number;
  gzip: number;
  brotli: number;
}

export interface PesoBuild {
  version: string;
  generadoEn: string;
  jsInicial: { archivos: PesoArchivoBuild[]; bytes: number; gzip: number; brotli: number };
  cssInicial: { archivos: PesoArchivoBuild[]; bytes: number; gzip: number; brotli: number };
  html: PesoArchivoBuild | null;
  jsDiferido: { archivos: number; bytes: number; gzip: number };
}

/** Respuesta de /api/superadmin/play-store. */
export type DescargasPlay =
  | { configurado: false; falta: string }
  | {
      configurado: true;
      paquete: string;
      totalUsuarios: number | null;
      dispositivosActivos: number | null;
      ultimaFecha: string | null;
      porDia: Array<{ fecha: string; instalaciones: number; desinstalaciones: number }>;
      archivos: string[];
    };
