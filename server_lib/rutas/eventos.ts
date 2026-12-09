/**
 * Lectura del registro de eventos para la pestaña «Auditoría» del superadmin:
 * actividad de la gente y fallos, por páginas de 100, y los resúmenes de uso
 * por app y de fallos más repetidos.
 *
 * Exige `ver_auditoria`, el mismo permiso del historial de seguridad.
 */
import { Router } from 'express';
import { clienteAdmin, exigirPermiso } from '../nucleo.ts';
import { type GrupoApp, esGrupoApp } from '../../src/lib/clienteApp.ts';
import { type FilaFallo, type FilaUso, resumirFallos, resumirUsoPorApp } from '../resumenEventos.ts';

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

/** Un valor para comparar tal cual, o null si no vino o no cabe en la columna. */
export const textoExacto = (valor: unknown, maximo: number): string | null =>
  typeof valor === 'string' && valor.length > 0 && valor.length <= maximo ? valor : null;

/** Cuántos nombres técnicos equivalentes acepta una búsqueda (los manda la pantalla). */
const MAX_TERMINOS = 15;

/** `tambien` puede llegar una vez o repetido; cada término se limpia igual que la búsqueda. */
export const terminosExtra = (valor: unknown): string[] => {
  const lista: unknown[] = Array.isArray(valor) ? valor : [valor];
  return [...new Set(lista.map(limpiarBusqueda).filter((t): t is string => t !== null))].slice(0, MAX_TERMINOS);
};

/** El filtro `or=(…)` de la búsqueda: lo escrito en todas las columnas, y los nombres técnicos en acción y ruta. */
export const filtroBusqueda = (buscar: string | null, extra: readonly string[]): string | null => {
  const partes: string[] = [];
  if (buscar) {
    partes.push(`usuario_email.ilike.*${buscar}*`, `accion.ilike.*${buscar}*`, `ruta.ilike.*${buscar}*`, `detalle.ilike.*${buscar}*`);
  }
  for (const t of extra) partes.push(`accion.ilike.*${t}*`, `ruta.ilike.*${t}*`);
  return partes.length > 0 ? partes.join(',') : null;
};

/** Cómo se filtra cada tipo de app en `dispositivo` (ver grupoDeCliente en src/lib/clienteApp.ts). */
const FILTRO_APP: Record<GrupoApp, { valores: string[] } | { prefijo: string }> = {
  play: { valores: ['android-play', 'app-expo'] },
  pwa: { prefijo: 'pwa-' },
  navegador: { prefijo: 'web-' },
  'otra-app': { valores: ['webview'] },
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
  const app = esGrupoApp(req.query.app) ? req.query.app : null;
  // Filtros exactos: «Ver actividad» desde Usuarios y tocar un fallo frecuente.
  // Van como `eq`, que el cliente de Supabase codifica: no pasan por la limpieza del `or`.
  const correo = textoExacto(req.query.correo, 320);
  const accion = textoExacto(req.query.accion, 160);
  const ruta = textoExacto(req.query.ruta, 300);
  const filtro = filtroBusqueda(buscar, terminosExtra(req.query.tambien));

  let consulta = cliente
    .from('registro_eventos')
    .select('id, creado_en, tipo, origen, usuario_email, accion, ruta, estado, duracion_ms, veces, detalle, version_app, dispositivo')
    .eq('tipo', tipo);
  if (origen) consulta = consulta.eq('origen', origen);
  if (app) {
    const f = FILTRO_APP[app];
    consulta = 'prefijo' in f ? consulta.like('dispositivo', `${f.prefijo}%`) : consulta.in('dispositivo', f.valores);
  }
  if (correo) consulta = consulta.eq('usuario_email', correo);
  if (accion) consulta = consulta.eq('accion', accion);
  if (ruta) consulta = consulta.eq('ruta', ruta);
  if (antes) consulta = consulta.lt('creado_en', antes);
  if (filtro) consulta = consulta.or(filtro);

  const { data, error } = await consulta.order('creado_en', { ascending: false }).limit(POR_PAGINA);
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

// PostgREST corta cada respuesta en 1.000 filas: se pide por páginas hasta un
// tope, para que un día raro no deje el panel cargando sin fin. Si se llega al
// tope, la respuesta lo dice con `parcial`.
const PAGINA_RESUMEN = 1000;
const MAX_FILAS_RESUMEN = 20_000;
const DIAS_USO = new Set([1, 7, 30]);

const leerPaginado = async <Fila>(
  pedir: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>,
): Promise<{ filas: Fila[]; parcial: boolean; error: { code?: string; message: string } | null }> => {
  const filas: Fila[] = [];
  for (let inicio = 0; inicio < MAX_FILAS_RESUMEN; inicio += PAGINA_RESUMEN) {
    const { data, error } = await pedir(inicio, inicio + PAGINA_RESUMEN - 1);
    if (error) return { filas, parcial: true, error };
    const pagina = (data ?? []) as Fila[];
    filas.push(...pagina);
    if (pagina.length < PAGINA_RESUMEN) return { filas, parcial: false, error: null };
  }
  return { filas, parcial: true, error: null };
};

rutasEventos.get('/api/registro-eventos/resumen', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'Falta configuración de Supabase' });

  const acceso = await exigirPermiso(cliente, token, 'ver_auditoria');
  if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

  const dias = DIAS_USO.has(Number(req.query.dias)) ? Number(req.query.dias) : 7;
  const ahora = Date.now();
  const desdeUso = new Date(ahora - dias * 24 * 60 * 60 * 1000).toISOString();
  const desdeFallos = new Date(ahora - 24 * 60 * 60 * 1000).toISOString();

  // El id desempata las filas del mismo instante para que ninguna página repita ni salte filas.
  const [uso, fallos] = await Promise.all([
    leerPaginado<FilaUso>((desde, hasta) => cliente
      .from('registro_eventos')
      .select('tipo, usuario_id, dispositivo, version_app, ruta, veces')
      .gte('creado_en', desdeUso)
      .not('dispositivo', 'is', null)
      .order('creado_en', { ascending: false })
      .order('id', { ascending: false })
      .range(desde, hasta)),
    leerPaginado<FilaFallo>((desde, hasta) => cliente
      .from('registro_eventos')
      .select('origen, accion, ruta, estado, usuario_id, veces, creado_en')
      .eq('tipo', 'error')
      .gte('creado_en', desdeFallos)
      .order('creado_en', { ascending: false })
      .order('id', { ascending: false })
      .range(desde, hasta)),
  ]);

  const error = uso.error ?? fallos.error;
  if (error) {
    if (faltaTabla(error)) return res.status(200).json({ falta_migracion: true });
    console.error('[registro-eventos] No se pudo resumir:', error.message);
    return res.status(500).json({ error: 'No se pudo leer el resumen del registro.' });
  }

  return res.status(200).json({
    dias,
    usoPorApp: resumirUsoPorApp(uso.filas),
    fallosFrecuentes: resumirFallos(fallos.filas),
    parcial: uso.parcial || fallos.parcial,
  });
});
