/**
 * Resumen: las cifras de un vistazo que abren el panel de superadmin.
 *
 * Las de usuarios salen de la lista que el panel ya tiene cargada; las demás
 * son conteos que hace el servidor.
 */
import { useCallback, useState } from 'react';
import { bogotaDate } from '../../features/lukapp/lib/localDate';
import { apiUrl } from '../../lib/api';
import { diasHasta } from '../estadisticas';
import { tokenSesion } from './sesion';
import type { Perfil } from './tipos';

const DIA_MS = 86_400_000;

/** null = esa cifra no se pudo contar; nunca se cambia por un cero. */
export interface CifrasResumen {
  movimientosTotal: number | null;
  movimientos30: number | null;
  movimientosAntes: number | null;
  premium: number | null;
  premiumCortesia: number | null;
  consultasIA30: number | null;
  visitas30: number | null;
  fallos24h: number | null;
}

export interface ResumenUsuarios {
  total: number;
  /** Abrieron LukApp en los últimos 30 días. Suma hoy + semana + mes. */
  activos30: number;
  nuevos30: number;
  /** Los que llegaron en los 30 días anteriores a esos, para comparar. */
  nuevosAntes: number;
  /** Cada persona cae en un solo grupo: juntos suman el total. */
  grupos: { hoy: number; semana: number; mes: number; dormidos: number; nunca: number };
  nuevosPorDia: Array<{ fecha: string; nuevos: number }>;
}

export const resumirUsuarios = (usuarios: readonly Perfil[], ahora: Date): ResumenUsuarios => {
  const hoy = bogotaDate(ahora);
  const dias = diasHasta(ahora, 60);
  const porDia = new Map(dias.map((d) => [d, 0]));
  const grupos = { hoy: 0, semana: 0, mes: 0, dormidos: 0, nunca: 0 };

  for (const u of usuarios) {
    const registro = bogotaDate(new Date(u.created_at));
    if (porDia.has(registro)) porDia.set(registro, porDia.get(registro)! + 1);

    if (!u.ultimo_acceso_at) {
      grupos.nunca += 1;
      continue;
    }
    const acceso = new Date(u.ultimo_acceso_at);
    const hace = ahora.getTime() - acceso.getTime();
    if (bogotaDate(acceso) === hoy) grupos.hoy += 1;
    else if (hace <= 7 * DIA_MS) grupos.semana += 1;
    else if (hace <= 30 * DIA_MS) grupos.mes += 1;
    else grupos.dormidos += 1;
  }

  const sumar = (fechas: string[]) => fechas.reduce((total, f) => total + porDia.get(f)!, 0);
  return {
    total: usuarios.length,
    activos30: grupos.hoy + grupos.semana + grupos.mes,
    nuevos30: sumar(dias.slice(30)),
    nuevosAntes: sumar(dias.slice(0, 30)),
    grupos,
    nuevosPorDia: dias.slice(30).map((fecha) => ({ fecha, nuevos: porDia.get(fecha)! })),
  };
};

export const useResumenAdmin = () => {
  const [cifras, setCifras] = useState<CifrasResumen | null>(null);
  const [cargandoResumen, setCargandoResumen] = useState(false);
  const [errorResumen, setErrorResumen] = useState<string | null>(null);

  const fetchResumen = useCallback(async () => {
    setCargandoResumen(true);
    setErrorResumen(null);
    try {
      const res = await fetch(apiUrl('/api/superadmin/resumen'), {
        headers: { Authorization: `Bearer ${await tokenSesion()}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo cargar el resumen.');
      setCifras(data as CifrasResumen);
    } catch (error) {
      console.error('Error cargando el resumen:', error);
      setErrorResumen(error instanceof Error ? error.message : 'No se pudo cargar el resumen.');
    } finally {
      setCargandoResumen(false);
    }
  }, []);

  return { cifras, cargandoResumen, errorResumen, fetchResumen };
};

export type ResumenAdmin = ReturnType<typeof useResumenAdmin>;
