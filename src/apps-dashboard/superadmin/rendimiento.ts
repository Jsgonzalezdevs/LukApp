/**
 * Pestaña de rendimiento: lo que tarda la web en los teléfonos, cuánto pesa el
 * JS inicial de esta versión y las descargas de Google Play.
 *
 * Las tres fuentes se piden por separado y cada una puede fallar sola: que
 * Google no responda no debería esconder el LCP, ni al revés.
 */
import { useCallback, useMemo, useState } from 'react';
import type { GrupoDispositivo, ResumenRendimientoWeb } from '../../lib/rendimientoWeb';
import { apiUrl } from '../../lib/api';
import { VERSION } from '../../version';
import { formatearFechaCorta } from './formato';
import { tokenSesion } from './sesion';
import type { BarraItem, DescargasPlay, PesoBuild } from './tipos';

export interface RendimientoWebRespuesta {
  dias: number;
  desde: string;
  migracionPendiente: boolean;
  truncado: boolean;
  resumen: ResumenRendimientoWeb;
}

const leerJson = async <T,>(respuesta: Response, mensaje: string): Promise<T> => {
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !datos) throw new Error((datos as { error?: string } | null)?.error || mensaje);
  return datos as T;
};

export const useRendimientoAdmin = () => {
  const [rango, setRango] = useState(30);
  // Lo que se pidió medir es el celular; el resto queda a un toque.
  const [dispositivo, setDispositivo] = useState<GrupoDispositivo>('movil');

  const [web, setWeb] = useState<RendimientoWebRespuesta | null>(null);
  const [cargandoWeb, setCargandoWeb] = useState(false);
  const [errorWeb, setErrorWeb] = useState<string | null>(null);

  const [play, setPlay] = useState<DescargasPlay | null>(null);
  const [cargandoPlay, setCargandoPlay] = useState(false);
  const [errorPlay, setErrorPlay] = useState<string | null>(null);

  const [build, setBuild] = useState<PesoBuild | null>(null);
  const [errorBuild, setErrorBuild] = useState<string | null>(null);

  const cargarWeb = useCallback(async () => {
    setCargandoWeb(true);
    setErrorWeb(null);
    try {
      const token = await tokenSesion();
      const respuesta = await fetch(apiUrl(`/api/superadmin/rendimiento?dias=${rango}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setWeb(await leerJson<RendimientoWebRespuesta>(respuesta, 'No se pudo cargar el rendimiento.'));
    } catch (error) {
      setErrorWeb(error instanceof Error ? error.message : 'No se pudo cargar el rendimiento.');
    } finally {
      setCargandoWeb(false);
    }
  }, [rango]);

  const cargarPlay = useCallback(async (actualizar = false) => {
    setCargandoPlay(true);
    setErrorPlay(null);
    try {
      const token = await tokenSesion();
      const respuesta = await fetch(apiUrl(`/api/superadmin/play-store${actualizar ? '?actualizar=1' : ''}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPlay(await leerJson<DescargasPlay>(respuesta, 'No se pudieron leer las descargas de Google Play.'));
    } catch (error) {
      setErrorPlay(error instanceof Error ? error.message : 'No se pudieron leer las descargas de Google Play.');
    } finally {
      setCargandoPlay(false);
    }
  }, []);

  // Es un archivo estático del mismo sitio, no de la API. El `?v=` separa la
  // copia de cada versión en la caché del service worker.
  const cargarBuild = useCallback(async () => {
    setErrorBuild(null);
    try {
      const respuesta = await fetch(`/rendimiento-build.json?v=${VERSION}`, { cache: 'no-cache' });
      const datos = await respuesta.json().catch(() => null) as PesoBuild | null;
      if (!respuesta.ok || !datos?.jsInicial) throw new Error('sin-build');
      setBuild(datos);
    } catch {
      setBuild(null);
      setErrorBuild('El peso se calcula al compilar: en desarrollo no existe. Aparece en la versión publicada.');
    }
  }, []);

  const fetchRendimiento = useCallback(() => {
    void cargarWeb();
    void cargarBuild();
    if (!play) void cargarPlay();
  }, [cargarWeb, cargarBuild, cargarPlay, play]);

  const grupo = web?.resumen.porDispositivo[dispositivo] ?? null;

  const itemsPlay: BarraItem[] = useMemo(() => {
    if (!play?.configurado) return [];
    return play.porDia.slice(-30).map((dia) => ({
      id: dia.fecha,
      etiqueta: formatearFechaCorta(dia.fecha),
      subetiqueta: dia.fecha,
      valor: dia.instalaciones,
      secundario: dia.desinstalaciones,
    }));
  }, [play]);

  const sumaPlay = useMemo(() => ({
    instalaciones: itemsPlay.reduce((t, i) => t + i.valor, 0),
    desinstalaciones: itemsPlay.reduce((t, i) => t + (i.secundario ?? 0), 0),
  }), [itemsPlay]);

  return {
    rango,
    setRango,
    dispositivo,
    setDispositivo,
    web,
    grupo,
    cargandoWeb,
    errorWeb,
    play,
    cargandoPlay,
    errorPlay,
    cargarPlay,
    build,
    errorBuild,
    fetchRendimiento,
    itemsPlay,
    sumaPlay,
  };
};

export type RendimientoAdmin = ReturnType<typeof useRendimientoAdmin>;
