/**
 * Rutas de la pestaña «Rendimiento» del superadmin: lo que tarda la web en el
 * teléfono de la gente y las descargas de la app en Google Play.
 *
 * Las dos exigen `ver_visitantes`, el mismo permiso de la analítica de
 * tráfico: son números del mismo tipo, sin datos de nadie en particular.
 */
import { Router } from 'express';
import { clienteAdmin, exigirPermiso, fechaBogotaHoy } from '../nucleo.ts';
import { type FilaRendimientoWeb, resumirRendimientoWeb } from '../../src/lib/rendimientoWeb.ts';
import { type ResumenDescargasPlay, configuracionReportesPlay, leerDescargasPlay } from '../descargasPlay.ts';
import { ErrorGooglePlay } from '../googlePlay.ts';

export const rutasRendimiento = Router();

const RANGOS = new Set([7, 30, 90]);
const POR_PAGINA = 1000;
// 200 mil filas son ~35 mil cargas de página: si se llega aquí, tocará
// resumir en SQL. Hasta entonces, leer todo da percentiles exactos.
const MAX_PAGINAS = 200;

const faltaTabla = (error: { code?: string; message?: string } | null): boolean =>
  error?.code === '42P01' || error?.code === 'PGRST205';

rutasRendimiento.get('/api/superadmin/rendimiento', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'La medición todavía no está configurada.' });

  const dias = typeof req.query.dias === 'string' ? Number(req.query.dias) : Number.NaN;
  if (!Number.isInteger(dias) || !RANGOS.has(dias)) {
    return res.status(400).json({ error: 'El rango no es válido.' });
  }

  try {
    const acceso = await exigirPermiso(cliente, token, 'ver_visitantes');
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    const inicio = new Date(`${fechaBogotaHoy()}T00:00:00-05:00`);
    inicio.setUTCDate(inicio.getUTCDate() - (dias - 1));
    const desde = inicio.toISOString();

    const filas: FilaRendimientoWeb[] = [];
    let truncado = false;
    for (let pagina = 0; ; pagina += 1) {
      if (pagina === MAX_PAGINAS) { truncado = true; break; }
      const { data, error } = await cliente
        .from('rendimiento_web')
        .select('vista,metrica,valor,superficie,dispositivo,version')
        .gte('creado_en', desde)
        .order('id', { ascending: true })
        .range(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA - 1);
      if (error && faltaTabla(error)) {
        return res.status(200).json({ dias, desde, migracionPendiente: true, truncado: false, resumen: resumirRendimientoWeb([]) });
      }
      if (error) throw error;
      filas.push(...((data ?? []) as FilaRendimientoWeb[]));
      if (!data || data.length < POR_PAGINA) break;
    }

    return res.status(200).json({ dias, desde, migracionPendiente: false, truncado, resumen: resumirRendimientoWeb(filas) });
  } catch (error) {
    console.error('Error cargando el rendimiento web:', error);
    return res.status(500).json({ error: 'No se pudo cargar el rendimiento.' });
  }
});

// Google actualiza los reportes una vez al día como mucho: pedirlos cada vez
// que alguien abre la pestaña solo gastaría cuota y haría lenta la pestaña.
const DURACION_CACHE_MS = 60 * 60 * 1000;
let cachePlay: { venceMs: number; datos: ResumenDescargasPlay & { archivos: string[] } } | null = null;
export const reiniciarCacheDescargasPlay = () => { cachePlay = null; };

rutasRendimiento.get('/api/superadmin/play-store', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'Falta configurar Supabase.' });

  try {
    const acceso = await exigirPermiso(cliente, token, 'ver_visitantes');
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    const estado = configuracionReportesPlay();
    if ('falta' in estado) return res.status(200).json({ configurado: false, falta: estado.falta });

    const forzar = req.query.actualizar === '1';
    if (!cachePlay || forzar || cachePlay.venceMs < Date.now()) {
      cachePlay = { venceMs: Date.now() + DURACION_CACHE_MS, datos: await leerDescargasPlay(estado.config) };
    }
    return res.status(200).json({ configurado: true, paquete: estado.config.paquete, ...cachePlay.datos });
  } catch (error) {
    if (error instanceof ErrorGooglePlay) {
      return res.status(502).json({ error: error.message });
    }
    console.error('Error leyendo descargas de Google Play:', error);
    return res.status(500).json({ error: 'No se pudieron leer las descargas de Google Play.' });
  }
});
