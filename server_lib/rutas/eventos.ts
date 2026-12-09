/**
 * Lectura del registro de eventos para la pestaña «Auditoría» del superadmin:
 * actividad de la gente y fallos, por páginas de 100.
 *
 * Exige `ver_auditoria`, el mismo permiso del historial de seguridad.
 */
import { Router } from 'express';
import { clienteAdmin, exigirPermiso } from '../nucleo.ts';

export const rutasEventos = Router();

const POR_PAGINA = 100;
const TIPOS = new Set(['actividad', 'error']);
const ORIGENES = new Set(['app', 'servidor']);

const faltaTabla = (error: { code?: string; message?: string } | null): boolean =>
  error?.code === '42P01' || error?.code === 'PGRST205';

/** Lo que entra en un filtro `or=(…)` de PostgREST sin romper su sintaxis. */
export const limpiarBusqueda = (texto: unknown): string | null => {
  if (typeof texto !== 'string') return null;
  const limpio = texto.replace(/[,()*%\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return limpio.length >= 2 ? limpio : null;
};

rutasEventos.get('/api/registro-eventos', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'Falta configuración de Supabase' });

  const acceso = await exigirPermiso(cliente, token, 'ver_auditoria');
  if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

  const tipo = typeof req.query.tipo === 'string' && TIPOS.has(req.query.tipo) ? req.query.tipo : null;
  if (!tipo) return res.status(400).json({ error: 'El tipo no es válido.' });
  const origen = typeof req.query.origen === 'string' && ORIGENES.has(req.query.origen) ? req.query.origen : null;
  const antes = typeof req.query.antes === 'string' && !Number.isNaN(Date.parse(req.query.antes))
    ? new Date(req.query.antes).toISOString()
    : null;
  const buscar = limpiarBusqueda(req.query.buscar);

  let consulta = cliente
    .from('registro_eventos')
    .select('id, creado_en, tipo, origen, usuario_email, accion, ruta, estado, duracion_ms, veces, detalle, version_app, dispositivo')
    .eq('tipo', tipo)
    .order('creado_en', { ascending: false })
    .limit(POR_PAGINA);
  if (origen) consulta = consulta.eq('origen', origen);
  if (antes) consulta = consulta.lt('creado_en', antes);
  if (buscar) {
    consulta = consulta.or(`usuario_email.ilike.*${buscar}*,accion.ilike.*${buscar}*,ruta.ilike.*${buscar}*,detalle.ilike.*${buscar}*`);
  }

  const { data, error } = await consulta;
  if (error) {
    if (faltaTabla(error)) return res.status(200).json({ eventos: [], hayMas: false, falta_migracion: true });
    console.error('[registro-eventos] No se pudo leer:', error.message);
    return res.status(500).json({ error: 'No se pudo leer el registro.' });
  }

  // El resumen solo hace falta en la primera página.
  let resumen: { errores24h: number | null; actividad24h: number | null } | undefined;
  if (!antes) {
    const desde = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const contar = (t: string) => cliente
      .from('registro_eventos')
      .select('id', { count: 'exact', head: true })
      .eq('tipo', t)
      .gte('creado_en', desde);
    const [errores, actividad] = await Promise.all([contar('error'), contar('actividad')]);
    resumen = { errores24h: errores.count ?? null, actividad24h: actividad.count ?? null };
  }

  const eventos = data ?? [];
  return res.status(200).json({ eventos, hayMas: eventos.length === POR_PAGINA, resumen });
});
