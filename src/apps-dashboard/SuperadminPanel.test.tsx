// @vitest-environment jsdom
/**
 * Recorre el panel de superadmin como lo haría quien lo administra: cada
 * pestaña, cada modal y los formularios con error y con envío. Sirve de red
 * para cambiar su estructura sin cambiar lo que se ve ni lo que se manda a la
 * API: con VOLCADO_SUPERADMIN=<carpeta> además escribe el HTML de cada paso y
 * las llamadas hechas, para comparar dos versiones del panel byte por byte.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const clienteFalso = {
  auth: {
    getSession: async () => ({
      data: { session: { access_token: 'token-admin', refresh_token: 'refresco', user: { email: 'admin@lukapp.co', user_metadata: { usuario: 'Admin' } } } },
    }),
    getUser: async () => ({ data: { user: { id: 'u-yo' } } }),
    verifyOtp: async () => ({ error: null }),
  },
};
vi.mock('../features/lukapp/data/supabase', () => ({ obtenerSupabase: () => clienteFalso }));

import { SuperadminPanel } from './SuperadminPanel';
import { resumirRendimientoWeb } from '../lib/rendimientoWeb';

const USUARIOS = [
  { id: 'u-yo', email: 'admin@lukapp.co', usuario: 'Admin', rol: 'admin', rol_personalizado_id: null, created_at: '2026-01-10T12:00:00Z', ultimo_acceso_at: '2026-11-26T20:15:00Z' },
  { id: 'u-ana', email: 'ana@correo.co', usuario: 'Ana', rol: 'usuario', rol_personalizado_id: 'r-soporte', created_at: '2026-03-02T12:00:00Z', ultimo_acceso_at: null },
  { id: 'u-beto', email: 'beto@correo.co', usuario: null, rol: 'usuario', rol_personalizado_id: null, created_at: '2026-05-20T12:00:00Z', ultimo_acceso_at: '2026-11-20T09:00:00Z' },
];
const ROLES = {
  roles: [
    { id: 'r-soporte', nombre: 'Soporte', descripcion: 'Atiende cuentas', permisos: ['editar_usuario', 'ver_metricas_ia'] },
    { id: 'r-vacio', nombre: 'Observador', descripcion: null, permisos: [] },
  ],
  catalogoPermisos: [
    { clave: 'crear_usuario', descripcion: 'Crear usuarios' },
    { clave: 'editar_usuario', descripcion: 'Editar usuarios' },
    { clave: 'ver_metricas_ia', descripcion: 'Ver métricas de IA' },
  ],
};
const METRICAS = {
  fecha: '2026-11-27', proveedor: 'Groq Cloud', modelo: 'openai/gpt-oss-20b', hayIA: true,
  tokensHoy: 7356, limiteTokensDiariosReferencia: 200000, llamadasHoy: 2, llamadasExitosas: 1, llamadasFallback: 1,
  limiteTokensProveedorMinuto: 8000, tokensProveedorRestantesMinuto: 680, limiteSolicitudesProveedorDia: 1000,
  solicitudesProveedorRestantesDia: 999, porcentajeCapacidadTokens: 91.5, cuotaProveedorObservadaEn: '2026-11-27T12:31:51Z',
  latenciaPromedioMs: 1840, costoEstimadoCop: 0, origenMetricas: 'supabase', diagnosticoTelemetria: null,
  consumoPorUsuario: [{ usuarioEmail: 'ana@correo.co', consultas: 2, exitosas: 1, locales: 1, tokens: 7356 }],
  valoraciones: { dias: 30, utiles: 3, noUtiles: 1, motivos: [{ clave: 'cifras', etiqueta: '🔢 Cifras equivocadas', veces: 1 }] },
  peticionesRecientes: [
    { id: 'p1', timestamp: '2026-11-27T12:31:51Z', usuarioEmail: 'ana@correo.co', proveedor: 'Groq', modelo: 'openai/gpt-oss-20b', promptTokens: 6936, completionTokens: 420, totalTokens: 7356, duracionMs: 1840, exito: true, promptText: '¿Cómo voy este mes?', respuestaTexto: JSON.stringify([{ id: 'a', titulo: 'Vas bien', detalle: 'Gastaste menos que en octubre.', tono: 'bien' }]) },
    { id: 'p2', timestamp: '2026-11-27T13:00:00Z', usuarioEmail: 'ana@correo.co', proveedor: 'Ninguno', modelo: 'local', promptTokens: 30, completionTokens: 0, totalTokens: 30, duracionMs: 12000, exito: false, motivo: 'groq:429', promptText: 'hola' },
  ],
};
const VISITAS = {
  visitas: [
    { creado_en: '2026-11-26T15:00:00Z', ruta: '/', pais: 'CO', dispositivo: 'movil', fuente: 'google.com', visitante: 'v1' },
    { creado_en: '2026-11-26T16:30:00Z', ruta: '/finanzas', pais: 'CO', dispositivo: 'escritorio', fuente: 'directo', visitante: 'v2' },
    { creado_en: '2026-11-25T02:00:00Z', ruta: '/', pais: 'MX', dispositivo: 'tablet', fuente: 'instagram.com', visitante: 'v3' },
  ],
  hoy: { fecha: '2026-11-27', visitas_hoy: 14, unicos_hoy: 9 },
};
const LOGS = { logs: [{ id: 'l1', timestamp: '2026-11-26T18:00:00Z', adminEmail: 'admin@lukapp.co', action: 'Editó usuario', targetUser: 'ana@correo.co', details: 'Cambió el rol' }] };
const FALLOS = {
  eventos: [{
    id: 'e1', creado_en: '2026-11-26T18:05:00Z', tipo: 'error', origen: 'servidor', usuario_email: 'ana@correo.co',
    accion: 'Falló: Preguntó al asesor IA', ruta: '/api/asesor-ia', estado: 500, duracion_ms: 812, veces: 3,
    detalle: 'Se cayó el modelo', version_app: '12.4.0', dispositivo: null,
  }],
  hayMas: false,
  resumen: { errores24h: 3, actividad24h: 41 },
};
const RESUMEN_REGISTRO = {
  dias: 7,
  usoPorApp: [
    { grupo: 'play', personas: 2, aperturas: 5, versiones: [{ version: '12.6.0', personas: 2 }] },
    { grupo: 'pwa', personas: 1, aperturas: 3, versiones: [] },
    { grupo: 'navegador', personas: 0, aperturas: 0, versiones: [] },
    { grupo: 'otra-app', personas: 0, aperturas: 0, versiones: [] },
  ],
  fallosFrecuentes: [{
    origen: 'servidor', accion: 'Falló: Preguntó al asesor IA', ruta: '/api/asesor-ia', estado: 500, veces: 3, personas: 1, ultimo: '2026-11-27T13:00:00Z',
  }],
  parcial: false,
};
const RESUMEN = { movimientosTotal: 5400, movimientos30: 1234, movimientosAntes: 900, premium: 6, premiumCortesia: 2, consultasIA30: 321, visitas30: null, fallos24h: 4 };
const RACHA = { rachaActual: 12, rachaMaxima: 30, diasRegalados: 3, anotadoHoy: false };

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
let llamadas: Llamada[] = [];

const responder = (datos: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json' } }));

const fetchFalso = vi.fn((entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(entrada), 'http://localhost');
  const metodo = (init?.method ?? 'GET').toUpperCase();
  const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
  llamadas.push({ metodo, ruta: `${url.pathname}${url.search}`, cuerpo });
  const r = url.pathname;
  if (r === '/api/superadmin/usuarios') return responder({ usuarios: USUARIOS });
  if (r === '/api/superadmin/resumen') return responder(RESUMEN);
  if (r === '/api/roles') return responder(ROLES);
  if (r === '/api/metricas-ia') return responder(METRICAS);
  if (r === '/api/superadmin/visitas') return responder(VISITAS);
  if (r === '/api/superadmin/rendimiento') return responder(RENDIMIENTO);
  if (r === '/api/superadmin/play-store') return responder(PLAY);
  if (r === '/rendimiento-build.json') return responder(BUILD);
  if (r === '/api/auditoria-logs') return responder(LOGS);
  if (r === '/api/registro-eventos/resumen') return responder(RESUMEN_REGISTRO);
  if (r === '/api/registro-eventos') return responder(url.searchParams.get('tipo') === 'error' ? FALLOS : { eventos: [], hayMas: false, resumen: FALLOS.resumen });
  if (r === '/api/superadmin/legal/terminos' && metodo === 'GET') return responder({ contenido: 'Términos vigentes de prueba.', actualizadoEn: '2026-10-01T15:00:00Z' });
  if (r === '/api/superadmin/legal/terminos') return responder({ contenido: cuerpo?.contenido, actualizadoEn: '2026-11-27T15:00:00Z' });
  if (r === '/api/superadmin/racha') return responder(metodo === 'GET' ? RACHA : { ...RACHA, rachaActual: 12 + Number(cuerpo?.dias ?? 0) });
  if (r === '/api/superadmin/ia/conocimiento') return responder({ documentos: [] });
  if (r === '/api/superadmin/facturacion') return responder({
    planes: [],
    resumen: { premiumActivas: 1, mensuales: 1, anuales: 0, cortesia: 0, estimadoMensualCop: 14900 },
    puedeAdministrar: true,
    pasarela: { codigo: 'wompi', habilitada: false, ambiente: null },
    suscripciones: [],
    usuarios: [],
  });
  if (r === '/api/crear-usuario') return responder({ error: 'Ese correo ya existe' }, 409);
  if (r === '/api/editar-usuario' || r === '/api/crear-rol' || r === '/api/editar-rol' || r === '/api/eliminar-rol' || r === '/api/eliminar-usuario') return responder({ ok: true });
  return responder({});
});

const RENDIMIENTO = {
  dias: 30,
  desde: '2026-10-29T05:00:00.000Z',
  migracionPendiente: false,
  truncado: false,
  resumen: resumirRendimientoWeb([
    { vista: 'v1', metrica: 'LCP', valor: 3200, superficie: 'portada', dispositivo: 'movil', version: '12.20.4' },
    { vista: 'v1', metrica: 'CLS', valor: 0.31, superficie: 'portada', dispositivo: 'movil', version: '12.20.4' },
    { vista: 'v1', metrica: 'JS', valor: 118.2, superficie: 'portada', dispositivo: 'movil', version: '12.20.4' },
    { vista: 'v2', metrica: 'LCP', valor: 1500, superficie: 'app', dispositivo: 'escritorio', version: '12.20.4' },
  ]),
};
const BUILD = {
  version: '12.3.0',
  generadoEn: '2026-12-06T12:00:00Z',
  jsInicial: { archivos: [{ archivo: 'assets/react-x.js', bytes: 182951, gzip: 57252, brotli: 49492 }], bytes: 182951, gzip: 57252, brotli: 49492 },
  cssInicial: { archivos: [], bytes: 0, gzip: 0, brotli: 0 },
  html: { archivo: 'index.html', bytes: 41279, gzip: 11082, brotli: 9484 },
  jsDiferido: { archivos: 118, bytes: 1662513, gzip: 503693 },
};
const PLAY = { configurado: false, falta: 'GOOGLE_PLAY_BUCKET_REPORTES' };

const DIRECTORIO = process.env.VOLCADO_SUPERADMIN;
let paso = 0;
const volcar = (nombre: string, contenedor: HTMLElement) => {
  paso += 1;
  if (!DIRECTORIO) return;
  mkdirSync(DIRECTORIO, { recursive: true });
  writeFileSync(path.join(DIRECTORIO, `${String(paso).padStart(2, '0')}-${nombre}.html`), contenedor.innerHTML.replace(/></g, '>\n<'));
};
const volcarLlamadas = (nombre: string) => {
  if (!DIRECTORIO) return;
  writeFileSync(path.join(DIRECTORIO, `llamadas-${nombre}.json`), JSON.stringify(llamadas, null, 1));
};

const pestana = (nombre: RegExp) => {
  const nav = screen.getByRole('navigation', { name: 'Secciones del superadmin' });
  fireEvent.click(within(nav).getByRole('button', { name: nombre }));
};
const props = { onBack: vi.fn(), tema: 'claro' as const, onCambiarTema: vi.fn() };

beforeEach(() => {
  llamadas = [];
  paso = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-27T15:00:00Z'));
  vi.stubGlobal('fetch', fetchFalso);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('SuperadminPanel', () => {
  // Recorre siete pestañas: aislada tarda ~1,5 s, pero con toda la suite en
  // paralelo pasaba de los 5 s por defecto sin que nada estuviera roto.
  it('admin: usuarios, roles, términos, planes, IA, tráfico y auditoría', { timeout: 15_000 }, async () => {
    const { container } = render(<SuperadminPanel rol="admin" permisos={[]} {...props} />);
    pestana(/^Usuarios/);
    await screen.findByText('ana@correo.co');
    await screen.findByText('Soporte', { selector: 'span' });
    expect(screen.getByRole('button', { name: /^Usuarios\s*3$/ })).toBeTruthy();
    volcar('usuarios', container);

    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre, correo o celular...'), { target: { value: 'beto' } });
    expect(screen.queryByText('ana@correo.co')).toBeNull();
    expect(screen.getByText('Exportar a Excel (1)')).toBeTruthy();
    volcar('busqueda', container);
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre, correo o celular...'), { target: { value: '' } });

    // Ordenar al tocar los títulos: abre por registro, lo más nuevo primero.
    const correos = () => [...container.querySelectorAll('tbody tr')].map((fila) => fila.querySelector('p:last-child')!.textContent);
    const titulo = (nombre: string) => screen.getByRole('columnheader', { name: nombre });
    expect(correos()).toEqual(['beto@correo.co', 'ana@correo.co', 'admin@lukapp.co']);
    expect(titulo('Registro').getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(within(titulo('Último acceso')).getByRole('button'));
    expect(correos()).toEqual(['admin@lukapp.co', 'beto@correo.co', 'ana@correo.co']);
    expect(titulo('Último acceso').getAttribute('aria-sort')).toBe('descending');
    expect(titulo('Registro').getAttribute('aria-sort')).toBe('none');
    fireEvent.click(within(titulo('Último acceso')).getByRole('button'));
    expect(correos()).toEqual(['beto@correo.co', 'admin@lukapp.co', 'ana@correo.co']);

    // Crear: contraseña débil, luego una válida que el servidor rechaza.
    fireEvent.click(screen.getByRole('button', { name: /Nuevo Usuario/ }));
    expect(screen.getByText('Crear Nuevo Usuario')).toBeTruthy();
    volcar('modal-crear', container);
    const modalCrear = screen.getByText('Crear Nuevo Usuario').closest('div.relative') as HTMLElement;
    fireEvent.change(modalCrear.querySelector('input[type="email"]')!, { target: { value: 'nuevo@correo.co' } });
    fireEvent.change(modalCrear.querySelector('input[type="password"]')!, { target: { value: 'debil' } });
    fireEvent.click(within(modalCrear).getByRole('button', { name: 'Crear' }));
    await waitFor(() => expect(modalCrear.querySelector('.text-red-600')).toBeTruthy());
    volcar('crear-debil', container);
    fireEvent.change(modalCrear.querySelector('input[type="password"]')!, { target: { value: 'Segura#2026' } });
    fireEvent.click(within(modalCrear).getByRole('button', { name: 'Crear' }));
    await screen.findByText('Ese correo ya existe');
    volcar('crear-rechazado', container);
    fireEvent.click(within(modalCrear).getByRole('button', { name: 'Cancelar' }));

    // Editar a otra persona y guardar; editar la propia cuenta.
    const filaAna = screen.getByText('ana@correo.co').closest('tr')!;
    fireEvent.click(within(filaAna).getByTitle('Editar usuario'));
    expect(screen.getByText('Editar Usuario')).toBeTruthy();
    volcar('modal-editar', container);
    const modalEditar = screen.getByText('Editar Usuario').closest('div.relative') as HTMLElement;
    fireEvent.change(modalEditar.querySelector('input[type="text"]')!, { target: { value: 'Ana María' } });
    fireEvent.click(within(modalEditar).getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(screen.queryByText('Editar Usuario')).toBeNull());

    await waitFor(() => expect(screen.getByText('admin@lukapp.co').closest('tr')).toBeTruthy());
    fireEvent.click(within(screen.getByText('admin@lukapp.co').closest('tr')!).getByTitle('Editar usuario'));
    await screen.findByText(/Esta es tu propia cuenta/);
    volcar('modal-editar-propia', container);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    // Eliminar, asesorar y racha.
    fireEvent.click(within(screen.getByText('beto@correo.co').closest('tr')!).getByTitle('Eliminar usuario'));
    expect(screen.getByText('Eliminar Usuario')).toBeTruthy();
    volcar('modal-eliminar', container);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(screen.queryByText('Eliminar Usuario')).toBeNull());

    fireEvent.click(within(screen.getByText('ana@correo.co').closest('tr')!).getByTitle(/Ver finanzas como/));
    expect(screen.getByText('Iniciar Modo Asesoría')).toBeTruthy();
    volcar('modal-asesorar', container);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    fireEvent.click(screen.getByRole('button', { name: /Sumar días de racha a Ana/ }));
    await screen.findByText('12');
    volcar('modal-racha', container);
    fireEvent.change(screen.getByLabelText('Días a sumar'), { target: { value: '400' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sumar días' }));
    await screen.findByText('Escribe cuántos días sumar, de 1 a 365.');
    fireEvent.change(screen.getByLabelText('Días a sumar'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sumar días' }));
    await screen.findByText('17');
    volcar('racha-sumada', container);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    // Roles.
    pestana(/^Roles$/);
    await screen.findByText('Atiende cuentas');
    volcar('roles', container);
    fireEvent.click(screen.getByRole('button', { name: /Nuevo Rol/ }));
    const modalRol = screen.getByText('Nuevo Rol', { selector: 'h3' }).closest('div.relative') as HTMLElement;
    fireEvent.change(within(modalRol).getByPlaceholderText('Ej: Supervisor'), { target: { value: 'Analista' } });
    fireEvent.click(within(modalRol).getByLabelText('Ver métricas de IA'));
    volcar('modal-nuevo-rol', container);
    fireEvent.click(within(modalRol).getByRole('button', { name: 'Crear' }));
    await waitFor(() => expect(screen.queryByText('Nuevo Rol', { selector: 'h3' })).toBeNull());
    fireEvent.click(screen.getAllByTitle('Editar rol')[0]);
    expect(screen.getByText('Editar Rol')).toBeTruthy();
    volcar('modal-editar-rol', container);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getAllByTitle('Eliminar rol')[1]);
    volcar('modal-eliminar-rol', container);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(screen.queryByText('Eliminar Rol')).toBeNull());

    // Términos.
    pestana(/^Términos$/);
    await waitFor(() => expect((screen.getByLabelText('Contenido publicado') as HTMLTextAreaElement).value).toBe('Términos vigentes de prueba.'));
    volcar('terminos', container);
    fireEvent.change(screen.getByLabelText('Contenido publicado'), { target: { value: 'Nuevos términos.' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar y publicar/ }));
    await screen.findByText('Los términos y condiciones ya están publicados.');
    volcar('terminos-publicados', container);

    // Planes.
    pestana(/^Planes$/);
    await act(async () => { await Promise.resolve(); });
    volcar('planes', container);

    // IA & Tokens y el detalle de una consulta.
    pestana(/IA & Tokens/);
    await screen.findByText('Groq Cloud');
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/superadmin/ia/conocimiento')).toBe(true));
    await act(async () => { await Promise.resolve(); });
    const util = screen.getByRole('region', { name: 'Valoración de respuestas' });
    expect(util.textContent).toContain('75%');
    expect(util.textContent).toContain('4 en total');
    expect(util.textContent).toContain('🔢 Cifras equivocadas1');
    volcar('ia-tokens', container);
    fireEvent.click(screen.getAllByRole('button', { name: /Chat/ })[0]);
    await screen.findByText('Vas bien');
    volcar('detalle-consulta', container);
    fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' }).at(-1)!);
    fireEvent.click(screen.getAllByRole('button', { name: /Chat/ })[1]);
    await screen.findByText(/Motor Local \(groq:429\)/);
    volcar('detalle-consulta-local', container);
    fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' }).at(-1)!);

    // Tráfico y cambio de rango.
    pestana(/Analítica de tráfico/);
    await screen.findByText('Visitas de hoy');
    volcar('trafico', container);
    fireEvent.click(screen.getByRole('button', { name: '7 días' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/superadmin/visitas?dias=7')).toBe(true));
    await screen.findByText('Visitas de hoy');
    volcar('trafico-7-dias', container);

    // Auditoría.
    pestana(/Auditoría/);
    await screen.findByText('Editó usuario');
    volcar('auditoria', container);
    fireEvent.click(screen.getByRole('tab', { name: /Fallos/ }));
    // El título técnico se traduce: sale en «Lo que más falla» y en la lista.
    await screen.findByText('Lo que más falla · últimas 24 h');
    await waitFor(() => expect(screen.getAllByText('No se pudo responder su pregunta a Luki')).toHaveLength(2));
    expect(screen.getByText('3 veces · 1 persona · hace 2 h')).toBeTruthy();
    // Al tocar la fila de la lista se abre la explicación.
    fireEvent.click(screen.getAllByText('No se pudo responder su pregunta a Luki')[1]!);
    expect(screen.getByText('Qué significa')).toBeTruthy();
    expect(screen.getByText('500 · Error interno del servidor')).toBeTruthy();
    expect(screen.getByText('×3')).toBeTruthy();
    expect(screen.getByText('41')).toBeTruthy();
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/registro-eventos?tipo=error')).toBe(true));
    volcar('auditoria-fallos', container);

    // Tocar un fallo frecuente deja solo ese fallo.
    fireEvent.click(screen.getAllByText('No se pudo responder su pregunta a Luki')[0]!);
    await waitFor(() => expect(llamadas.some((l) => {
      const q = new URL(l.ruta, 'http://localhost').searchParams;
      return q.get('accion') === 'Falló: Preguntó al asesor IA' && q.get('ruta') === '/api/asesor-ia';
    })).toBe(true));
    expect(screen.getByText('Solo «No se pudo responder su pregunta a Luki»')).toBeTruthy();

    volcarLlamadas('admin');
  });

  it('resumen: abre primero, separa activos de totales y lleva al detalle', async () => {
    const { container } = render(<SuperadminPanel rol="admin" permisos={[]} {...props} />);
    expect(await screen.findByRole('button', { name: /^Usuarios totales\s*3/ })).toBeTruthy();
    // Admin y Beto entraron hace menos de 30 días; Ana nunca ha entrado.
    expect(screen.getByRole('button', { name: /^Usuarios activos\s*2.*67 % del total/ })).toBeTruthy();
    expect(await screen.findByText('1.234')).toBeTruthy();
    expect(screen.getByText('Vigentes · 2 de cortesía')).toBeTruthy();
    // Lo que no se pudo contar no se disfraza de cero.
    expect(screen.getByRole('button', { name: /^Páginas vistas\s*—/ })).toBeTruthy();
    volcar('resumen', container);
    fireEvent.click(screen.getByRole('button', { name: /^Usuarios totales/ }));
    expect(await screen.findByText('ana@correo.co')).toBeTruthy();
  });

  it('menú de celular: dice dónde estás y se cierra al elegir', async () => {
    render(<SuperadminPanel rol="admin" permisos={[]} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar de sección. Estás en Resumen' }));
    const menus = screen.getAllByRole('navigation', { name: 'Secciones del superadmin' });
    expect(menus).toHaveLength(2);
    fireEvent.click(within(menus[0]!).getByRole('button', { name: 'Roles' }));
    expect(await screen.findByText('Atiende cuentas')).toBeTruthy();
    expect(screen.getAllByRole('navigation', { name: 'Secciones del superadmin' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Cambiar de sección. Estás en Roles' })).toBeTruthy();
  });

  it('rendimiento: muestra el celular primero, el peso del build y qué falta para Google Play', async () => {
    const { container } = render(<SuperadminPanel rol="admin" permisos={[]} {...props} />);
    pestana(/^Usuarios/);
    await screen.findByText('ana@correo.co');
    pestana(/^Rendimiento$/);

    // El p75 sale en la tarjeta y se repite en las tablas por pantalla y por versión.
    expect((await screen.findAllByText('3,2 s')).length).toBe(3);
    expect(screen.getAllByText('0,31').length).toBe(3);
    expect(screen.getAllByText('118 KB').length).toBe(3);
    expect(screen.getByText('1 carga · mediana 3,2 s', { exact: false })).toBeTruthy();
    expect(screen.getByText(/Solo 1 carga medida/)).toBeTruthy();
    // Total del build y su único archivo.
    expect((await screen.findAllByText('48,3 KB')).length).toBe(2);
    expect(await screen.findByText(/Falta GOOGLE_PLAY_BUCKET_REPORTES en Render/)).toBeTruthy();
    expect(llamadas.some((l) => l.ruta === '/api/superadmin/rendimiento?dias=30')).toBe(true);
    expect(llamadas.some((l) => l.ruta.startsWith('/rendimiento-build.json?v='))).toBe(true);
    volcar('rendimiento-celular', container);

    fireEvent.click(screen.getByRole('button', { name: /^Computador/ }));
    expect(screen.getAllByText('1,5 s').length).toBe(3);

    fireEvent.click(screen.getByRole('button', { name: '7 días' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/superadmin/rendimiento?dias=7')).toBe(true));
  });

  it('auditoría: uso por app, filtro por app y «Ver actividad» desde Usuarios', async () => {
    render(<SuperadminPanel rol="admin" permisos={[]} {...props} />);
    pestana(/^Usuarios/);
    await screen.findByText('ana@correo.co');

    // Desde la fila de Ana se abre su actividad.
    fireEvent.click(screen.getByRole('button', { name: 'Ver la actividad de Ana' }));
    expect(await screen.findByText('Actividad de ana@correo.co')).toBeTruthy();
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/registro-eventos?tipo=actividad&correo=ana%40correo.co')).toBe(true));

    // Cuánta gente usa cada app; tocar la tarjeta filtra la lista.
    await screen.findByText('Quién usa cada app');
    expect(screen.getByText('5 aperturas')).toBeTruthy();
    expect(screen.getByText('v12.6.0 (2)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^PWA/ }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/registro-eventos?tipo=actividad&app=pwa&correo=ana%40correo.co')).toBe(true));
    expect(screen.getByText('Solo PWA')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/registro-eventos/resumen?dias=30')).toBe(true));

    // Al quitar el filtro de la persona se ve la de todos.
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro: Actividad de ana@correo.co' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/registro-eventos?tipo=actividad&app=pwa')).toBe(true));

    // Lo escrito se busca también con su nombre técnico.
    fireEvent.change(screen.getByPlaceholderText(/Buscar por correo/), { target: { value: 'movimientos' } });
    await waitFor(() => expect(llamadas.some((l) => {
      const q = new URL(l.ruta, 'http://localhost').searchParams;
      return q.get('buscar') === 'movimientos' && q.getAll('tambien').includes('transacciones');
    })).toBe(true));

    // Salir de Auditoría olvida a la persona.
    pestana(/Usuarios/);
    await screen.findByText('ana@correo.co');
    fireEvent.click(screen.getByRole('button', { name: 'Ver la actividad de Ana' }));
    pestana(/^Roles$/);
    pestana(/Auditoría/);
    expect(await screen.findByText('Editó usuario')).toBeTruthy();
  });

  it('rol personalizado: solo ve las pestañas de sus permisos', async () => {
    const { container } = render(<SuperadminPanel rol="usuario" permisos={['ver_metricas_ia', 'ver_visitantes']} {...props} />);
    await screen.findByText('Groq Cloud');
    expect(screen.queryByRole('button', { name: /Usuarios/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Roles$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Resumen$/ })).toBeNull();
    expect(llamadas.some((l) => l.ruta === '/api/superadmin/resumen')).toBe(false);
    expect(screen.queryByText('Conocimiento de LukApp para la IA')).toBeNull();
    volcar('personalizado-inicio', container);
    volcarLlamadas('personalizado');
  });
});
