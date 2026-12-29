import React, { Suspense, lazy, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import '../features/lukapp/lukapp.css';
import { useSesion } from '../features/lukapp/data/useSesion';
import { useTema } from '../features/lukapp/data/useTema';
import { aprendiendoLaApp } from '../features/lukapp/data/usePreferencias';
import { obtenerSupabase } from '../features/lukapp/data/supabase';
import { BASE_LUKAPP, esRutaConfirmacionPago, segmentosDe, useRuta } from '../features/lukapp/data/useRuta';
import { ShieldAlert, LogOut } from 'lucide-react';
import { PantallaCarga } from '../features/lukapp/components/PantallaCarga';
import { registrarVisita } from '../lib/visita';
import { activarProteccionCodigo } from '../lib/proteccionCodigo';
import { apiUrl } from '../lib/api';
import { cabecerasCliente } from '../lib/clienteApp';
import { PWAInstall } from '../features/lukapp/components/landing/PWAInstall';
import { EVENTO_MOSTRAR_INSTALACION_PWA } from '../features/lukapp/dev/consolaVistas';
import { esDominioAppPrincipal } from '../features/lukapp/lib/dominios';
import { esPwaInstalada } from '../lib/pwaInstalada';

// La portada solo se ve desde aquí al volver a `/` sin recargar. Importada de
// una vez, cada apertura de la app bajaba también la portada y sus estilos.
const LandingLukApp = lazy(() => import('../features/lukapp/components/LandingLukApp').then(({ LandingLukApp }) => ({ default: LandingLukApp })));
const LegalLukApp = lazy(() => import('../features/lukapp/components/LegalLukApp').then(({ LegalLukApp }) => ({ default: LegalLukApp })));

/* La portada es la única ruta pública. Separar las vistas privadas evita que
   quien apenas llega descargue OCR, analítica y el dashboard antes de decidir
   crear una cuenta, que es un coste directo para LCP e INP. */
const LoginPanel = lazy(() => import('../features/lukapp/components/LoginPanel').then(({ LoginPanel }) => ({ default: LoginPanel })));
const LukAppMain = lazy(() => import('../features/lukapp/LukAppApp').then(({ LukAppMain }) => ({ default: LukAppMain })));
const AppLauncher = lazy(() => import('./AppLauncher').then(({ AppLauncher }) => ({ default: AppLauncher })));
const SuperadminPanel = lazy(() => import('./SuperadminPanel').then(({ SuperadminPanel }) => ({ default: SuperadminPanel })));
const EstadisticasPanel = lazy(() => import('./EstadisticasPanel').then(({ EstadisticasPanel }) => ({ default: EstadisticasPanel })));
const ConfirmacionPagoWompi = lazy(() => import('../features/lukapp/components/ConfirmacionPagoWompi').then(({ ConfirmacionPagoWompi }) => ({ default: ConfirmacionPagoWompi })));

const VistaConCarga: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense
    fallback={<PantallaCarga />}
  >
    {children}
  </Suspense>
);

const ADMIN_BACKUP_KEY = '__admin_session_backup__';
const IMPERSONATED_USER_KEY = '__impersonated_user__';

/**
 * Los tokens de una suplantación administrativa no deben sobrevivir al cierre
 * del navegador. Se migra una sola vez el formato antiguo de localStorage para
 * no dejar a un administrador atrapado a mitad de una sesión ya iniciada.
 */
const leerDatoDeSuplantacion = (clave: string): string | null => {
  try {
    const actual = sessionStorage.getItem(clave);
    if (actual !== null) return actual;
    const anterior = localStorage.getItem(clave);
    if (anterior === null) return null;
    sessionStorage.setItem(clave, anterior);
    localStorage.removeItem(clave);
    return anterior;
  } catch {
    return null;
  }
};

const leerJsonDeSuplantacion = <T,>(clave: string): T | null => {
  const dato = leerDatoDeSuplantacion(clave);
  if (!dato) return null;
  try {
    return JSON.parse(dato) as T;
  } catch {
    return null;
  }
};

// `AppId` incluye `null`, y un objeto no puede tener `null` como llave -- por
// eso esto es una función y no un `Record<AppId, string>`.
const routeFor = (app: AppId): string => {
  switch (app) {
    case 'finanzas':
      return '/';
    case 'superadmin':
      return '/superadmin';
    case 'estadisticas':
      return '/estadisticas';
    default:
      return '/ecosistema';
  }
};

const RUTAS_CON_TITULO_PROPIO = new Set(['/legal', '/terminos']);

const titleFor = (app: AppId): string => {
  switch (app) {
    case 'finanzas':
      return 'App para Controlar Gastos en Colombia | LukApp';
    case 'superadmin':
      return 'LukApp — Superadmin';
    case 'estadisticas':
      return 'LukApp — Estadísticas';
    default:
      return 'LukApp — Ecosistema';
  }
};

function detectActiveAppFromPath(pathname: string): AppId {
  if (pathname.startsWith('/superadmin')) return 'superadmin';
  if (pathname.startsWith('/estadisticas')) return 'estadisticas';
  if (pathname.startsWith('/ecosistema')) return null;
  return 'finanzas';
}

const CLAVE_INSTALACION_PWA = 'lukapp-instalacion-pwa-v2';

interface AdminBackup {
  access_token: string;
  refresh_token: string;
  usuario?: string;
  email?: string;
}

export type AppId = 'finanzas' | 'superadmin' | 'estadisticas' | null;

export const AppsRoot: React.FC = () => {
  useEffect(() => {
    registrarVisita();
    activarProteccionCodigo();
  }, []);

  const sesion = useSesion();
  const { tema, setTema } = useTema();
  const [activeApp, setActiveApp] = useState<AppId>(() => detectActiveAppFromPath(window.location.pathname));
  const [rol, setRol] = useState<'admin' | 'usuario'>('usuario');
  const [permisos, setPermisos] = useState<string[]>([]);
  const [loadingRol, setLoadingRol] = useState(true);
  const [errorCargaRol, setErrorCargaRol] = useState(false);
  const [mostrarInstalacionPwa, setMostrarInstalacionPwa] = useState(false);
  const [vistaPreviaInstalacionPwa, setVistaPreviaInstalacionPwa] = useState(false);
  const ultimoAccesoRegistrado = useRef<string | null>(null);

  const { ruta, ir } = useRuta();
  const esConfirmacionPago = esRutaConfirmacionPago(ruta, window.location.search);
  const enPortada =
    !esDominioAppPrincipal() &&
    !esPwaInstalada() &&
    activeApp === 'finanzas' &&
    (segmentosDe(ruta).length === 0 || ruta === '/' || ruta === '/finanzas');
  const enRegistro = segmentosDe(ruta).join('/') === 'registro';
  const enLegal = ruta === '/legal' || ruta === '/terminos';

  // Una PWA ya instalada puede conservar la URL raíz de un manifiesto antiguo.
  // Además del `start_url` del manifiesto, esto repara instalaciones hechas
  // antes de que la PWA apuntara al Dashboard y deja la URL coherente al abrir.
  useEffect(() => {
    if (esPwaInstalada() && ruta === '/') ir('/app');
  }, [ir, ruta]);

  const [adminBackup, setAdminBackup] = useState<AdminBackup | null>(() =>
    leerJsonDeSuplantacion<AdminBackup>(ADMIN_BACKUP_KEY),
  );
  const [impersonatedUser, setImpersonatedUser] = useState<{ usuario: string | null; email: string } | null>(() =>
    leerJsonDeSuplantacion<{ usuario: string | null; email: string }>(IMPERSONATED_USER_KEY),
  );

  // La raíz ya está montada cuando el panel cambia la sesión. Sin esta
  // sincronización, la asesoría empieza bien pero el aviso y su salida no
  // aparecen hasta recargar la página.
  const sincronizarAsesoria = useCallback(() => {
    setAdminBackup(leerJsonDeSuplantacion<AdminBackup>(ADMIN_BACKUP_KEY));
    setImpersonatedUser(leerJsonDeSuplantacion<{ usuario: string | null; email: string }>(IMPERSONATED_USER_KEY));
  }, []);

  const volverAlAdmin = useCallback(async () => {
    if (!adminBackup) return;
    const cliente = obtenerSupabase();
    if (!cliente) return;
    const { error } = await cliente.auth.setSession({
      access_token: adminBackup.access_token,
      refresh_token: adminBackup.refresh_token,
    });
    // Si el admin no puede recuperar su sesión, se conserva el respaldo para
    // reintentar. Borrarlo aquí dejaría al superadmin dentro de la cuenta
    // asesorada sin forma de volver.
    if (error) {
      console.error('No se pudo volver a la sesión del superadmin:', error);
      return;
    }
    sessionStorage.removeItem(ADMIN_BACKUP_KEY);
    sessionStorage.removeItem(IMPERSONATED_USER_KEY);
    setAdminBackup(null);
    setImpersonatedUser(null);
    setActiveApp('superadmin');
  }, [adminBackup]);

  const emailAutenticado = sesion.estado.modo === 'autenticado' ? sesion.estado.email : undefined;

  // Una sesión persistida no dispara un inicio de sesión nuevo en Supabase.
  // Registrar esta apertura después de recuperar la sesión da al superadmin la
  // última vez que la persona realmente entró a LukApp, no la última contraseña
  // que escribió. Se ignoran fallos: este dato administrativo no debe impedir
  // usar las finanzas si el servidor está momentáneamente fuera de línea.
  useEffect(() => {
    if (sesion.estado.modo !== 'autenticado') {
      ultimoAccesoRegistrado.current = null;
      return;
    }
    // SuperadminPanel cambia la sesión directamente para asesorar; la marca
    // persistida existe antes del evento de Auth y es la fuente confiable aquí.
    // Esa entrada es soporte administrativo, no actividad del cliente.
    if (sessionStorage.getItem(ADMIN_BACKUP_KEY)) return;
    const userId = sesion.estado.userId;
    if (ultimoAccesoRegistrado.current === userId) return;

    let cancelado = false;
    const registrarAcceso = async () => {
      const cliente = obtenerSupabase();
      const { data: { session } } = await cliente!.auth.getSession();
      if (!session?.access_token || cancelado) return;
      const respuesta = await fetch(apiUrl('/api/registrar-ultimo-acceso'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          // Para que Auditoría diga si se abrió como PWA o en el navegador, y con qué versión.
          ...cabecerasCliente(),
        },
      });
      if (respuesta.ok && !cancelado) ultimoAccesoRegistrado.current = userId;
    };
    void registrarAcceso();
    return () => { cancelado = true; };
  }, [sesion.estado]);

  // Una invitación breve sirve mejor que un manual al entrar: en Chromium solo
  // aparece si el navegador ya permite abrir su confirmación nativa; en iOS
  // queda el único gesto que Apple no expone a la web. La marca v2 muestra la
  // mejora una vez también a quien ya había cerrado la guía antigua. Como la
  // instalación es del dispositivo, no se repite al cambiar de cuenta en él.
  useEffect(() => {
    if (sesion.estado.modo !== 'autenticado' && sesion.estado.modo !== 'local') return;
    if (esPwaInstalada()) return;
    try {
      if (localStorage.getItem(CLAVE_INSTALACION_PWA)) return;
    } catch {
      // Safari puede negar almacenamiento; la invitación sigue siendo útil
      // durante esta visita y nunca debe bloquear la app por ello.
    }
    // Mientras alguien está en la bienvenida o en la guía, el aviso espera: se
    // pinta encima de todo y tapaba justo lo que se le estaba enseñando.
    const id = window.setInterval(() => {
      if (aprendiendoLaApp()) return;
      window.clearInterval(id);
      setMostrarInstalacionPwa(true);
    }, 6000);
    return () => window.clearInterval(id);
  }, [sesion.estado]);

  const cerrarInstalacionPwa = () => {
    try {
      localStorage.setItem(CLAVE_INSTALACION_PWA, 'vista');
    } catch {
      // Cerrar debe funcionar incluso donde el navegador bloquea localStorage.
    }
    setMostrarInstalacionPwa(false);
    setVistaPreviaInstalacionPwa(false);
  };

  // El atajo solo existe en desarrollo o para superadmin. Escucharlo aquí
  // mantiene el aviso por encima de cualquier pantalla que se esté revisando.
  useEffect(() => {
    const mostrar = () => {
      setVistaPreviaInstalacionPwa(true);
      setMostrarInstalacionPwa(true);
    };
    window.addEventListener(EVENTO_MOSTRAR_INSTALACION_PWA, mostrar);
    return () => window.removeEventListener(EVENTO_MOSTRAR_INSTALACION_PWA, mostrar);
  }, []);

  // Cargar rol de Supabase con retry logic
  useEffect(() => {
    let cancelado = false;
    let timeoutId: NodeJS.Timeout | undefined;
    setLoadingRol(true);
    setErrorCargaRol(false);

    const cargarRol = async (intentos = 0) => {
      if (sesion.estado.modo !== 'autenticado') {
        setRol('usuario');
        setPermisos([]);
        setLoadingRol(false);
        return;
      }

      try {
        const cliente = obtenerSupabase();
        if (!cliente) throw new Error('No hay una sesión de Supabase configurada.');

        let rolBD: 'admin' | 'usuario' = 'usuario';
        let permisosAsignados: string[] = [];

        const {
          data: { session },
        } = await cliente.auth.getSession();

        // El rol y los permisos se piden a /api/mis-permisos, no directo a
        // Supabase: la tabla `roles` (permisos_por_rol incluida) es de
        // lectura admin-only a propósito (ver migración 0015), así que un
        // usuario con rol personalizado no podría leer sus propios permisos
        // con el cliente público aunque el nombre de columna fuera correcto.
        // Este endpoint corre con la llave de servicio y evita abrir esa
        // tabla a cualquiera con sesión.
        if (!session?.access_token) throw new Error('No hay una sesión activa.');
        const res = await fetch(apiUrl('/api/mis-permisos'), {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) throw new Error(`/api/mis-permisos respondió ${res.status}`);
        const data = await res.json();
        rolBD = data.rol === 'admin' ? 'admin' : 'usuario';
        permisosAsignados = Array.isArray(data.permisos) ? data.permisos : [];

        if (cancelado) return;
        setRol(rolBD);
        setPermisos(permisosAsignados);
        setLoadingRol(false);
        setErrorCargaRol(false);
      } catch {
        if (cancelado) return;

        const maxIntentosReintento = 3;
        const esperaExponencial = Math.min(1000 * Math.pow(2, intentos), 10000);

        if (intentos < maxIntentosReintento) {
          timeoutId = setTimeout(() => cargarRol(intentos + 1), esperaExponencial);
          return;
        }

        setRol('usuario');
        setPermisos([]);
        setLoadingRol(false);
        setErrorCargaRol(true);
      }
    };

    cargarRol();
    return () => {
      cancelado = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [sesion.estado.modo, emailAutenticado]);

  // Sync URL and document title based on active app
  useEffect(() => {
    const path = routeFor(activeApp);
    if (path && !window.location.pathname.startsWith(path)) {
      window.history.pushState(null, '', path);
    }
    // Las páginas legales ponen su propio título (LegalLukApp), igual al del HTML
    // generado para buscadores; este efecto corre después y lo pisaba.
    if (!RUTAS_CON_TITULO_PROPIO.has(window.location.pathname.replace(/\/+$/, ''))) document.title = titleFor(activeApp);
    // Cada vista principal empieza arriba. El navegador puede conservar el
    // offset anterior al cambiar con history.pushState, y en móvil eso se
    // ve como una carga incompleta o un salto de scroll.
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [activeApp]);

  // Handle browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      setActiveApp(detectActiveAppFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Estos dos hooks tienen que vivir aquí, antes de cualquier `return`
  // condicional de más abajo. Un hook declarado después de un `if (...)
  // return` se salta en algunos renders y se ejecuta en otros -- distinto
  // número de hooks entre un render y el siguiente, que es justo lo que
  // React no permite (era el causante del "Error #310: Rendered more hooks
  // than during the previous render", disparado cada vez que `activeApp`
  // cambiaba entre 'finanzas'/'superadmin'/'estadisticas' y el lanzador).
  const esAdminOStaff = useMemo(() => rol === 'admin' || permisos.length > 0, [rol, permisos]);

  useEffect(() => {
    if (
      activeApp === 'superadmin' &&
      sesion.estado.modo !== 'cargando' &&
      !loadingRol &&
      !esAdminOStaff &&
      !errorCargaRol
    ) {
      setActiveApp('finanzas');
      ir('/app');
    }
  }, [activeApp, errorCargaRol, esAdminOStaff, ir, loadingRol, sesion.estado.modo]);

  const handleSalir = useCallback(async () => {
    try {
      await sesion.salir();
    } catch (e) {
      console.error('Error during logout:', e);
    } finally {
      setActiveApp('finanzas');
      ir('/');
    }
  }, [ir, sesion]);

  const bannerAdmin = adminBackup ? (
    <div className="fixed top-0 left-0 right-0 z-[200] flex items-center justify-between gap-3 border-b border-amber-400/30 bg-amber-500 px-4 py-2.5 shadow-md">
      <div className="flex items-center gap-2 text-white">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <p className="text-xs font-semibold">
          Modo asesoría — viendo como{' '}
          <span className="font-bold">
            {impersonatedUser?.usuario || impersonatedUser?.email || 'usuario'}
          </span>
        </p>
      </div>
      <button
        onClick={volverAlAdmin}
        className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/30"
      >
        <LogOut className="h-3.5 w-3.5" />
        Volver a mi cuenta
      </button>
    </div>
  ) : null;

  if (enLegal) {
    return <VistaConCarga><LegalLukApp onVolver={() => ir('/')} /></VistaConCarga>;
  }

  if (sesion.estado.modo === 'cargando' || (sesion.estado.modo === 'autenticado' && loadingRol && activeApp !== 'finanzas')) {
    return <PantallaCarga />;
  }

  // Si el usuario llega por enlace de recuperación de contraseña: mostrar formulario de nueva clave
  if (sesion.enRecuperacion) {
    return (
      <VistaConCarga>
      <LoginPanel
        sesion={sesion}
        tema={tema}
        onCambiarTema={setTema}
        modoInicial="actualizar"
      />
      </VistaConCarga>
    );
  }

  // La portada, el acceso y el alta tienen rutas propias para poder enlazarlas
  // directamente sin duplicar los formularios ni sus estilos.
  if (sesion.estado.modo === 'anonimo') {
    if (enPortada) {
      const entrar = () => {
        ir(`${BASE_LUKAPP}/entrar`);
      };
      const registrarse = () => {
        ir(`${BASE_LUKAPP}/registro`);
      };
      return <VistaConCarga><LandingLukApp onGetStarted={registrarse} onLogin={entrar} /></VistaConCarga>;
    }
    return (
      <VistaConCarga>
      <LoginPanel
        sesion={sesion}
        tema={tema}
        onCambiarTema={setTema}
        modoInicial={enRegistro ? 'registrarse' : 'entrar'}
      />
      </VistaConCarga>
    );
  }

  // La portada es pública incluso con una sesión activa. Forzar `/app` desde
  // aquí convertía el enlace raíz en un callejón sin salida para quien ya usa
  // LukApp; no añade seguridad y tampoco es necesario para la PWA.
  if (enPortada) {
    const abrirApp = () => ir(`${BASE_LUKAPP}/app`);
    return <VistaConCarga><LandingLukApp onGetStarted={abrirApp} onLogin={abrirApp} /></VistaConCarga>;
  }

  if (esConfirmacionPago) {
    return (
      <VistaConCarga>
        <ConfirmacionPagoWompi
          onIrACuenta={() => ir(`${BASE_LUKAPP}/ajustes/cuenta`)}
          onIrAInicio={() => ir(`${BASE_LUKAPP}/app`)}
        />
      </VistaConCarga>
    );
  }

  if (activeApp === 'superadmin' && !esAdminOStaff) {
    return (
      <VistaConCarga>
        <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--fin-bg)] p-6 text-[var(--fin-ink)]">
          <section className="max-w-md rounded-3xl border border-[var(--fin-line)] bg-[var(--fin-card)] p-6 text-center shadow-sm" role="status">
            <h1 className="text-xl font-bold">No se pudo abrir esta pantalla</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--fin-ink-soft)]">
              Vuelve a intentarlo. Tus finanzas siguen disponibles.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700">
                Reintentar
              </button>
              <button type="button" onClick={() => { setActiveApp('finanzas'); ir('/app'); }} className="rounded-xl border border-[var(--fin-line)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--fin-soft)]">
                Volver
              </button>
            </div>
          </section>
        </main>
      </VistaConCarga>
    );
  }

  if (rol !== 'admin' && activeApp !== 'superadmin' && activeApp !== 'estadisticas') {
    return (
      <VistaConCarga>
      <div className={adminBackup ? 'pt-11' : ''}>
        {bannerAdmin}
        <LukAppMain esAdmin={false} />
        {mostrarInstalacionPwa && <PWAInstall onClose={cerrarInstalacionPwa} forzarVistaPrevia={vistaPreviaInstalacionPwa} />}
      </div>
      </VistaConCarga>
    );
  }

  if (activeApp === 'finanzas') {
    return (
      <VistaConCarga>
      <div className={adminBackup ? 'pt-11' : ''}>
        {bannerAdmin}
        <LukAppMain
          esAdmin={rol === 'admin'}
          permitirConsolaEnProduccion={rol === 'admin'}
        />
        {mostrarInstalacionPwa && <PWAInstall onClose={cerrarInstalacionPwa} forzarVistaPrevia={vistaPreviaInstalacionPwa} />}
      </div>
      </VistaConCarga>
    );
  }

  if (activeApp === 'superadmin' && esAdminOStaff) {
    return (
      <VistaConCarga>
      <div className={adminBackup ? 'pt-11' : ''}>
        {bannerAdmin}
        <SuperadminPanel
          rol={rol}
          permisos={permisos}
          onBack={() => setActiveApp(null)}
          onNavigateTo={(app) => setActiveApp(app as any)}
          onIniciarAsesoria={sincronizarAsesoria}
          tema={tema}
          onCambiarTema={setTema}
        />
      </div>
      </VistaConCarga>
    );
  }

  if (activeApp === 'estadisticas' && (rol === 'admin' || permisos.includes('ver_visitantes'))) {
    return (
      <VistaConCarga>
      <div className={adminBackup ? 'pt-11' : ''}>
        {bannerAdmin}
        <EstadisticasPanel onBack={() => setActiveApp(null)} tema={tema} onCambiarTema={setTema} />
      </div>
      </VistaConCarga>
    );
  }

  return (
    <VistaConCarga>
    <div className={adminBackup ? 'pt-11' : ''}>
      {bannerAdmin}
      <AppLauncher
        rol={rol}
        tienePermisos={permisos.length > 0}
        onSelectApp={setActiveApp}
        tema={tema}
        onCambiarTema={setTema}
        onSalir={handleSalir}
      />
    </div>
    </VistaConCarga>
  );
};
