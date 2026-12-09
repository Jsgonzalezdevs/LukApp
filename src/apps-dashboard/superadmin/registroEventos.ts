/**
 * Estado de las listas «Actividad» y «Fallos» de la pestaña Auditoría: pide
 * de a 100 eventos y sigue hacia atrás con «Cargar más».
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { tokenSesion } from './sesion';
import { apiUrl } from '../../lib/api';

export type TipoEvento = 'actividad' | 'error';
export type OrigenEvento = 'app' | 'servidor';

export interface EventoRegistro {
  id: string;
  creado_en: string;
  tipo: TipoEvento;
  origen: OrigenEvento;
  usuario_email: string | null;
  accion: string;
  ruta: string | null;
  estado: number | null;
  duracion_ms: number | null;
  veces: number;
  detalle: string | null;
  version_app: string | null;
  dispositivo: string | null;
}

export interface ResumenEventos {
  errores24h: number | null;
  actividad24h: number | null;
}

interface RespuestaEventos {
  eventos?: EventoRegistro[];
  hayMas?: boolean;
  resumen?: ResumenEventos;
  falta_migracion?: boolean;
  error?: string;
}

export const useRegistroEventos = (tipo: TipoEvento, origen: OrigenEvento | null, buscar: string) => {
  const [eventos, setEventos] = useState<EventoRegistro[]>([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [faltaMigracion, setFaltaMigracion] = useState(false);
  const [resumen, setResumen] = useState<ResumenEventos | null>(null);
  // Si se cambia de filtro mientras llega una página vieja, esa se descarta.
  const pedido = useRef(0);

  const pedir = useCallback(async (antes: string | null) => {
    const numero = ++pedido.current;
    setCargando(true);
    setError(null);
    try {
      const token = await tokenSesion();
      const params = new URLSearchParams({ tipo });
      if (origen) params.set('origen', origen);
      if (buscar.trim().length >= 2) params.set('buscar', buscar.trim());
      if (antes) params.set('antes', antes);
      const res = await fetch(apiUrl(`/api/registro-eventos?${params.toString()}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const datos = (await res.json().catch(() => ({}))) as RespuestaEventos;
      if (numero !== pedido.current) return;
      if (!res.ok) {
        setError(datos.error ?? 'No se pudo cargar el registro.');
        return;
      }
      setFaltaMigracion(Boolean(datos.falta_migracion));
      setHayMas(Boolean(datos.hayMas));
      if (datos.resumen) setResumen(datos.resumen);
      setEventos((previos) => (antes ? [...previos, ...(datos.eventos ?? [])] : datos.eventos ?? []));
    } catch {
      if (numero === pedido.current) setError('No se pudo cargar el registro.');
    } finally {
      if (numero === pedido.current) setCargando(false);
    }
  }, [tipo, origen, buscar]);

  useEffect(() => {
    // Espera un momento mientras se escribe en el buscador.
    const t = setTimeout(() => void pedir(null), 300);
    return () => clearTimeout(t);
  }, [pedir]);

  const recargar = useCallback(() => pedir(null), [pedir]);
  const cargarMas = useCallback(() => {
    const ultimo = eventos[eventos.length - 1];
    if (ultimo) void pedir(ultimo.creado_en);
  }, [eventos, pedir]);

  return { eventos, hayMas, cargando, error, faltaMigracion, resumen, recargar, cargarMas };
};
