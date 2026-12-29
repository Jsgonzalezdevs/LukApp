import React from 'react';
import {
  BarChart3,
  Cpu,
  CreditCard,
  FileText,
  Gauge,
  History,
  LayoutDashboard,
  ShieldAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { TabSuperadmin } from './tipos';

export interface SeccionSuperadmin {
  id: TabSuperadmin;
  texto: string;
  Icono: LucideIcon;
}

export interface GrupoSuperadmin {
  titulo: string;
  secciones: SeccionSuperadmin[];
}

/**
 * Las secciones que esta persona puede abrir, por grupos. La seguridad real
 * vive en exigirPermiso del backend: esto es solo para no ofrecer una sección
 * que va a devolver 403 en todo.
 */
export const gruposVisibles = (rol: 'admin' | 'usuario', puede: (permiso: string) => boolean): GrupoSuperadmin[] => {
  const esAdmin = rol === 'admin';
  const gestionaUsuarios = ['crear_usuario', 'editar_usuario', 'eliminar_usuario', 'impersonar_usuario'].some(puede);
  const grupos: Array<{ titulo: string; secciones: Array<SeccionSuperadmin & { visible: boolean }> }> = [
    {
      titulo: 'General',
      // Mezcla cifras de todas las secciones: solo para el admin fijo.
      secciones: [{ id: 'resumen', texto: 'Resumen', Icono: LayoutDashboard, visible: esAdmin }],
    },
    {
      titulo: 'Personas',
      secciones: [
        { id: 'usuarios', texto: 'Usuarios', Icono: Users, visible: gestionaUsuarios },
        // Gestionar el catálogo de roles no es un permiso delegable: si lo
        // fuera, alguien con 'editar_usuario' podría crearse un rol con todo
        // marcado y auto-asignárselo. Solo admin estricto.
        { id: 'roles', texto: 'Roles', Icono: ShieldAlert, visible: esAdmin },
      ],
    },
    {
      titulo: 'Negocio',
      secciones: [
        { id: 'facturacion', texto: 'Planes', Icono: CreditCard, visible: puede('ver_facturacion') },
        { id: 'legal', texto: 'Términos', Icono: FileText, visible: esAdmin },
      ],
    },
    {
      titulo: 'Seguimiento',
      secciones: [
        { id: 'ia-tokens', texto: 'IA & Tokens', Icono: Cpu, visible: puede('ver_metricas_ia') },
        { id: 'visitantes', texto: 'Analítica de tráfico', Icono: BarChart3, visible: puede('ver_visitantes') },
        { id: 'rendimiento', texto: 'Rendimiento', Icono: Gauge, visible: puede('ver_visitantes') },
        { id: 'auditoria', texto: 'Auditoría', Icono: History, visible: puede('ver_auditoria') },
      ],
    },
  ];
  return grupos
    .map((g) => ({ ...g, secciones: g.secciones.filter((s) => s.visible) }))
    .filter((g) => g.secciones.length > 0);
};

export const MenuSuperadmin: React.FC<{
  grupos: GrupoSuperadmin[];
  activa: TabSuperadmin;
  alElegir: (tab: TabSuperadmin) => void;
  totalUsuarios: number;
  hayIA: boolean;
  className?: string;
}> = ({ grupos, activa, alElegir, totalUsuarios, hayIA, className = '' }) => (
  <nav aria-label="Secciones del superadmin" className={className}>
    {grupos.map((g) => (
      <div key={g.titulo}>
        <p className="px-3 pb-1 text-[11px] font-semibold text-[var(--fin-ink-soft)]">{g.titulo}</p>
        {g.secciones.map(({ id, texto, Icono }) => (
          <button
            key={id}
            type="button"
            onClick={() => alElegir(id)}
            aria-current={activa === id ? 'page' : undefined}
            className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-bold transition-colors ${
              activa === id
                ? 'bg-purple-600 text-white'
                : 'text-[var(--fin-ink-soft)] hover:bg-[var(--fin-soft)] hover:text-[var(--fin-ink)]'
            }`}
          >
            <Icono className="h-4 w-4 shrink-0" />
            {texto}
            {id === 'usuarios' && <span className="ml-auto text-xs font-semibold tabular-nums">{totalUsuarios}</span>}
            {id === 'ia-tokens' && hayIA && <span className="ml-auto h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />}
          </button>
        ))}
      </div>
    ))}
  </nav>
);
