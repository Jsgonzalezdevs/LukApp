import React, { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, ChevronDown, ShieldAlert } from 'lucide-react';
import { TemaToggle } from '../features/lukapp/components/TemaToggle';
import type { Tema } from '../features/lukapp/data/useTema';
import { obtenerSupabase } from '../features/lukapp/data/supabase';
import { useBloqueoScroll } from '../features/lukapp/data/useBloqueoScroll';
import { VERSION_ETIQUETA } from '../version';
import { FacturacionPanel } from './FacturacionPanel';
import type { TabSuperadmin } from './superadmin/tipos';
import { useUsuariosAdmin } from './superadmin/usuarios';
import { useTerminosAdmin } from './superadmin/terminos';
import { useRolesAdmin } from './superadmin/roles';
import { useAuditoriaAdmin } from './superadmin/auditoria';
import { useMetricasIAAdmin } from './superadmin/metricasIA';
import { useVisitasAdmin } from './superadmin/visitas';
import { useRendimientoAdmin } from './superadmin/rendimiento';
import { useRachaAdmin } from './superadmin/racha';
import { useResumenAdmin } from './superadmin/resumen';
import { MenuSuperadmin, gruposVisibles } from './superadmin/MenuSuperadmin';
import { PestanaResumen } from './superadmin/PestanaResumen';
import { PestanaUsuarios } from './superadmin/PestanaUsuarios';
import { PestanaRoles } from './superadmin/PestanaRoles';
import { PestanaTerminos } from './superadmin/PestanaTerminos';
import { PestanaIATokens } from './superadmin/PestanaIATokens';
import { PestanaTrafico } from './superadmin/PestanaTrafico';
import { PestanaRendimiento } from './superadmin/PestanaRendimiento';
import { PestanaAuditoria } from './superadmin/PestanaAuditoria';
import { ModalUsuario } from './superadmin/ModalUsuario';
import { ModalRol } from './superadmin/ModalRol';
import { ModalEliminarRol } from './superadmin/ModalEliminarRol';
import { ModalRacha } from './superadmin/ModalRacha';
import { ModalEliminarUsuario } from './superadmin/ModalEliminarUsuario';
import { ModalAsesorar } from './superadmin/ModalAsesorar';
import { ModalDetalleConsulta } from './superadmin/ModalDetalleConsulta';

interface SuperadminPanelProps {
  rol: 'admin' | 'usuario';
  /** Los permisos del rol personalizado, si tiene uno. Vacío para 'admin'. */
  permisos: string[];
  onBack: () => void;
  onNavigateTo?: (app: string) => void;
  /** Actualiza la raíz con el respaldo recién guardado para mostrar la salida. */
  onIniciarAsesoria?: () => void;
  tema: Tema;
  onCambiarTema: (tema: Tema) => void;
}

export const SuperadminPanel: React.FC<SuperadminPanelProps> = ({ rol, permisos, onBack, onNavigateTo, onIniciarAsesoria, tema, onCambiarTema }) => {
  // 'admin' puede todo sin mirar `permisos` -- la misma garantía que
  // exigirPermiso en el backend: el rol fijo nunca depende de una lista bien
  // poblada. `puede` es la única función que el resto del componente debe
  // usar para decidir qué mostrar; nadie compara `permisos.includes(...)` a
  // mano para no repetir el `rol === 'admin' ||` en cada sitio.
  const puede = useCallback((permiso: string) => rol === 'admin' || permisos.includes(permiso), [rol, permisos]);

  const [tabActiva, setTabActiva] = useState<TabSuperadmin>(() => {
    if (rol === 'admin') return 'resumen';
    if (permisos.includes('crear_usuario') || permisos.includes('editar_usuario') || permisos.includes('eliminar_usuario') || permisos.includes('impersonar_usuario')) {
      return 'usuarios';
    }
    if (permisos.includes('ver_metricas_ia')) return 'ia-tokens';
    if (permisos.includes('ver_facturacion')) return 'facturacion';
    if (permisos.includes('ver_visitantes')) return 'visitantes';
    if (permisos.includes('ver_auditoria')) return 'auditoria';
    return 'usuarios';
  });

  const [menuAbierto, setMenuAbierto] = useState(false);

  // «Ver actividad» desde Usuarios: abre Auditoría con lo de esa persona. Se
  // olvida al salir de Auditoría, para que la próxima vez abra sin filtro.
  const [correoAuditoria, setCorreoAuditoria] = useState<string | null>(null);
  if (tabActiva !== 'auditoria' && correoAuditoria !== null) setCorreoAuditoria(null);
  const verActividad = useCallback((email: string) => {
    setCorreoAuditoria(email);
    setTabActiva('auditoria');
  }, []);


  // Cada tema guarda su estado en su propio hook, pero todos viven aquí: así
  // cambiar de pestaña no borra una búsqueda ni un formulario a medio llenar.
  const usuariosAdmin = useUsuariosAdmin({ onIniciarAsesoria, onNavigateTo });
  const terminosAdmin = useTerminosAdmin(rol);
  const rolesAdmin = useRolesAdmin();
  const auditoriaAdmin = useAuditoriaAdmin();
  const metricasIAAdmin = useMetricasIAAdmin();
  const visitasAdmin = useVisitasAdmin();
  const rendimientoAdmin = useRendimientoAdmin();
  const rachaAdmin = useRachaAdmin();
  const resumenAdmin = useResumenAdmin();

  const { usuarios, setLoadingUsuarios, setUsuarioActualId, fetchUsuarios, isModalOpen, borrando, impersonando } = usuariosAdmin;
  const { cargarTerminos } = terminosAdmin;
  const { roles, fetchRoles, modalRolAbierto, borrandoRol } = rolesAdmin;
  const { fetchAuditoria } = auditoriaAdmin;
  const { metricasIA, fetchMetricasIA, consultaDetalle } = metricasIAAdmin;
  const { fetchVisitas, fetchVisitasHoy } = visitasAdmin;
  const { rachaDe, abrirRacha } = rachaAdmin;

  useBloqueoScroll(
    isModalOpen || borrando !== null || impersonando !== null || consultaDetalle !== null ||
    modalRolAbierto || borrandoRol !== null || rachaDe !== null,
  );

  // Estos efectos deciden CUÁNDO se piden los datos (al montar, al cambiar de
  // pestaña o de permisos). Las funciones que llaman se recrean en cada render;
  // ponerlas como dependencias volvería a pedir todo en cada render.
  useEffect(() => {
    const cliente = obtenerSupabase();
    void cliente?.auth.getUser().then(({ data }) => setUsuarioActualId(data.user?.id ?? null));
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Bajo RLS, un rol personalizado sin ninguno de los 4 permisos de gestión
    // de usuarios recibiría de todos modos su propia fila, no una lista
    // vacía silenciosa -- pero no tiene sentido pedirla si no puede hacer
    // nada con ella.
    if (puede('crear_usuario') || puede('editar_usuario') || puede('eliminar_usuario') || puede('impersonar_usuario')) {
      fetchUsuarios();
    } else {
      setLoadingUsuarios(false);
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [puede]);

  useEffect(() => {
    if (tabActiva === 'resumen') void resumenAdmin.fetchResumen();
    if (tabActiva === 'ia-tokens') fetchMetricasIA();
    if (tabActiva === 'auditoria') fetchAuditoria();
    if (tabActiva === 'visitantes') {
      fetchVisitas();
    }
    if (tabActiva === 'roles' || (tabActiva === 'usuarios' && rol === 'admin')) fetchRoles();
    if (tabActiva === 'legal') cargarTerminos();
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [tabActiva, fetchVisitas, fetchVisitasHoy, rol]);

  useEffect(() => {
    if (tabActiva === 'rendimiento') rendimientoAdmin.fetchRendimiento();
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [tabActiva, rendimientoAdmin.rango]);

  useEffect(() => {
    if (tabActiva !== 'visitantes') return;
    const interval = setInterval(() => {
      fetchVisitasHoy();
    }, 60000);
    return () => clearInterval(interval);
  }, [tabActiva, fetchVisitas, fetchVisitasHoy]);

  useEffect(() => {
    if (tabActiva !== 'ia-tokens') return;
    const actualizarAlVolver = () => {
      if (document.visibilityState === 'visible') void fetchMetricasIA();
    };
    const interval = setInterval(fetchMetricasIA, 5000);
    window.addEventListener('focus', actualizarAlVolver);
    document.addEventListener('visibilitychange', actualizarAlVolver);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', actualizarAlVolver);
      document.removeEventListener('visibilitychange', actualizarAlVolver);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [tabActiva]);

  const grupos = gruposVisibles(rol, puede);
  const seccionActual = grupos.flatMap((g) => g.secciones).find((seccion) => seccion.id === tabActiva);
  const propsMenu = {
    grupos,
    activa: tabActiva,
    alElegir: (tab: TabSuperadmin) => { setTabActiva(tab); setMenuAbierto(false); },
    totalUsuarios: usuarios.length,
    hayIA: Boolean(metricasIA?.hayIA),
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--fin-bg)] font-sans text-[var(--fin-ink)] transition-colors duration-300">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--fin-line)] bg-[var(--fin-bg)]/80 px-4 py-3 backdrop-blur-xl transition-colors sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              aria-label="Volver"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--fin-ink-soft)] transition-colors hover:bg-[var(--fin-card)] hover:text-[var(--fin-ink)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 font-bold">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h1 className="flex items-center gap-2 text-base font-bold tracking-tight">
                  Superadmin
                  {/* La versión que está corriendo ahora mismo. Aquí arriba
                      porque quien administra necesita saber contra qué versión
                      está mirando los números de abajo. */}
                  <span className="rounded-md bg-[var(--fin-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--fin-ink-soft)]">
                    {VERSION_ETIQUETA}
                  </span>
                </h1>
                <p className="text-[11px] text-[var(--fin-ink-soft)]">Usuarios, roles y analítica del ecosistema</p>
              </div>
            </div>
          </div>

          <TemaToggle tema={tema} onCambiar={onCambiarTema} />
        </div>

        {/* En celular el menú se abre desde aquí; en pantallas anchas va al lado. */}
        <div
          className="relative mt-3 xl:hidden"
          onKeyDown={(e) => { if (e.key === 'Escape') setMenuAbierto(false); }}
        >
          <button
            type="button"
            onClick={() => setMenuAbierto((abierto) => !abierto)}
            aria-expanded={menuAbierto}
            aria-label={`Cambiar de sección. Estás en ${seccionActual?.texto ?? 'Superadmin'}`}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 text-sm font-bold"
          >
            {seccionActual && <seccionActual.Icono className="h-4 w-4 text-purple-600 dark:text-purple-400" />}
            {seccionActual?.texto}
            <ChevronDown className={`ml-auto h-4 w-4 text-[var(--fin-ink-soft)] transition-transform ${menuAbierto ? 'rotate-180' : ''}`} />
          </button>
          {menuAbierto && (
            <>
              <div className="fixed inset-0 h-[100dvh]" aria-hidden="true" onClick={() => setMenuAbierto(false)} />
              <MenuSuperadmin
                {...propsMenu}
                className="absolute inset-x-0 top-full mt-2 max-h-[70dvh] space-y-3 overflow-y-auto rounded-2xl border border-[var(--fin-line)] bg-[var(--fin-bg)] p-2 shadow-xl"
              />
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-7xl flex-1">
      <aside className="sticky top-[65px] hidden max-h-[calc(100dvh-65px)] w-56 shrink-0 self-start overflow-y-auto py-8 pl-6 xl:block">
        <MenuSuperadmin {...propsMenu} className="space-y-5" />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-6xl">
          {tabActiva === 'resumen' && rol === 'admin' && (
            <PestanaResumen r={resumenAdmin} u={usuariosAdmin} irA={setTabActiva} />
          )}

          {/* ========================================================================= */}
          {/* TAB 1: GESTIÓN DE USUARIOS */}
          {/* ========================================================================= */}
          {tabActiva === 'usuarios' && (
            <PestanaUsuarios
              u={usuariosAdmin}
              roles={roles}
              puede={puede}
              abrirRacha={abrirRacha}
              verActividad={puede('ver_auditoria') ? verActividad : undefined}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB ROLES: ROLES PERSONALIZADOS */}
          {/* ========================================================================= */}
          {tabActiva === 'roles' && (
            <PestanaRoles r={rolesAdmin} />
          )}

          {tabActiva === 'legal' && rol === 'admin' && (
            <PestanaTerminos t={terminosAdmin} />
          )}

          {/* ========================================================================= */}
          {/* TAB: PLANES Y FACTURACIÓN */}
          {/* ========================================================================= */}
          {tabActiva === 'facturacion' && <FacturacionPanel />}

          {/* ========================================================================= */}
          {/* TAB 2: MONITOR DE IA & TOKENS */}
          {/* ========================================================================= */}
          {tabActiva === 'ia-tokens' && (
            <PestanaIATokens m={metricasIAAdmin} rol={rol} />
          )}

          {/* ========================================================================= */}
          {/* TAB 3: ANALÍTICA DE VISITANTES */}
          {/* ========================================================================= */}
          {tabActiva === 'visitantes' && (
            <PestanaTrafico v={visitasAdmin} />
          )}

          {/* ========================================================================= */}
          {/* TAB: RENDIMIENTO REAL Y DESCARGAS DE GOOGLE PLAY */}
          {/* ========================================================================= */}
          {tabActiva === 'rendimiento' && (
            <PestanaRendimiento r={rendimientoAdmin} />
          )}

          {/* ========================================================================= */}
          {/* TAB 4: AUDITORÍA & SEGURIDAD */}
          {/* ========================================================================= */}
          {tabActiva === 'auditoria' && (
            <PestanaAuditoria a={auditoriaAdmin} correo={correoAuditoria} alQuitarCorreo={() => setCorreoAuditoria(null)} />
          )}
        </div>
      </main>
      </div>

      {/* ========================================================================= */}
      {/* MODALES: CREAR / EDITAR USUARIO */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <ModalUsuario u={usuariosAdmin} rol={rol} roles={roles} />
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREAR / EDITAR ROL PERSONALIZADO */}
      {/* ========================================================================= */}
      {modalRolAbierto && (
        <ModalRol r={rolesAdmin} />
      )}

      {/* ========================================================================= */}
      {/* MODAL: ELIMINAR ROL */}
      {/* ========================================================================= */}
      {borrandoRol && (
        <ModalEliminarRol r={rolesAdmin} borrandoRol={borrandoRol} />
      )}

      {/* ========================================================================= */}
      {/* MODAL: SUMAR DÍAS DE RACHA */}
      {/* ========================================================================= */}
      {rachaDe && (
        <ModalRacha racha={rachaAdmin} rachaDe={rachaDe} />
      )}

      {/* ========================================================================= */}
      {/* MODAL: ELIMINAR USUARIO */}
      {/* ========================================================================= */}
      {borrando && (
        <ModalEliminarUsuario u={usuariosAdmin} borrando={borrando} />
      )}

      {/* ========================================================================= */}
      {/* MODAL: CONFIRMAR IMPERSONACIÓN / MODO ASESORÍA */}
      {/* ========================================================================= */}
      {impersonando && (
        <ModalAsesorar u={usuariosAdmin} impersonando={impersonando} />
      )}

      {/* ========================================================================= */}
      {/* MODAL: DETALLE DE CONVERSACIÓN / HISTORIAL DEL CHAT DE LA PERSONA */}
      {/* ========================================================================= */}
      {consultaDetalle && (
        <ModalDetalleConsulta m={metricasIAAdmin} consultaDetalle={consultaDetalle} />
      )}
    </div>
  );
};
