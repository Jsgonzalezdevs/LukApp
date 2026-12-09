/**
 * Estado de las listas «Actividad» y «Fallos» de la pestaña Auditoría: pide
 * de a 100 eventos y sigue hacia atrás con «Cargar más». También el resumen de
 * uso por app y de fallos más repetidos.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { tokenSesion } from './sesion';
import { apiUrl } from '../../lib/api';
import type { GrupoApp } from '../../lib/clienteApp';
import { nombresTecnicos } from './explicarEvento';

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

/** Un evento concreto, para ver solo sus repeticiones (se elige en «Lo que más falla»). */
export interface EventoExacto {
  accion: string;
  ruta: string | null;
}

export interface FiltrosEventos {
  origen: OrigenEvento | null;
  app: GrupoApp | null;
  buscar: string;
  /** Solo lo de esta persona («Ver actividad» desde Usuarios). */
  correo: string | null;
  exacto: EventoExacto | null;
}

export const useRegistroEventos = (tipo: TipoEvento, { origen, app, buscar, correo, exacto }: FiltrosEventos) => {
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
      if (app) params.set('app', app);
      if (correo) params.set('correo', correo);
      if (exacto) {
        params.set('accion', exacto.accion);
        if (exacto.ruta) params.set('ruta', exacto.ruta);
      }
      if (buscar.trim().length >= 2) {
        params.set('buscar', buscar.trim());
        // Lo que se lee en pantalla («movimientos») no es lo guardado («transacciones»).
        for (const tecnico of nombresTecnicos(buscar)) params.append('tambien', tecnico);
      }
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
  }, [tipo, origen, app, buscar, correo, exacto]);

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

export interface UsoApp {
  grupo: GrupoApp;
  personas: number;
  aperturas: number;
  versiones: { version: string; personas: number }[];
}

export interface FalloFrecuente {
  origen: OrigenEvento;
  accion: string;
  ruta: string | null;
  estado: number | null;
  veces: number;
  personas: number;
  ultimo: string;
}

export interface ResumenRegistro {
  dias: number;
  usoPorApp: UsoApp[];
  fallosFrecuentes: FalloFrecuente[];
  parcial: boolean;
}

/** Resumen de uso por app (en los últimos `dias`) y de fallos más repetidos (24 h). */
export const useResumenRegistro = (dias: number) => {
  const [resumen, setResumen] = useState<ResumenRegistro | null>(null);
  const [cargando, setCargando] = useState(false);
  const pedido = useRef(0);

  const recargar = useCallback(async () => {
    const numero = ++pedido.current;
    setCargando(true);
    try {
      const token = await tokenSesion();
      const res = await fetch(apiUrl(`/api/registro-eventos/resumen?dias=${dias}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const datos = (await res.json().catch(() => null)) as Partial<ResumenRegistro> | null;
      if (numero !== pedido.current) return;
      // Si falla, la lista sigue sirviendo: el resumen simplemente no se muestra.
      setResumen(res.ok && datos?.usoPorApp && datos.fallosFrecuentes ? (datos as ResumenRegistro) : null);
    } catch {
      if (numero === pedido.current) setResumen(null);
    } finally {
      if (numero === pedido.current) setCargando(false);
    }
  }, [dias]);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  return { resumen, cargando, recargar };
};
