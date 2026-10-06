import {
  BookOpen, ClipboardList, FileText, GraduationCap, Inbox, KeyRound, Layers,
  LayoutDashboard, LucideIcon, ScrollText, ShieldAlert, UserCog, UserPlus, Users,
} from 'lucide-react';
import type { Rol } from '@/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_BY_ROLE: Record<Rol, NavItem[]> = {
  ESTUDIANTE: [
    { to: '/estudiante/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/estudiante/kardex', label: 'Mi Kárdex', icon: GraduationCap },
    { to: '/estudiante/documentos', label: 'Mis Documentos', icon: FileText },
    { to: '/estudiante/solicitudes', label: 'Mis Solicitudes', icon: Inbox },
  ],
  PROFESOR: [
    { to: '/profesor/grupos', label: 'Mis Grupos', icon: BookOpen },
  ],
  JEFE_CARRERA: [
    { to: '/jefe-carrera/profesores', label: 'Profesores', icon: UserCog },
    { to: '/jefe-carrera/grupos', label: 'Grupos', icon: Layers },
    { to: '/jefe-carrera/asignacion', label: 'Asignación de alumnos', icon: UserPlus },
  ],
  ADMIN: [
    { to: '/admin/usuarios', label: 'Usuarios', icon: Users },
    { to: '/admin/roles', label: 'Roles y permisos', icon: KeyRound },
    { to: '/admin/operaciones', label: 'Operaciones condicionadas', icon: ShieldAlert },
    { to: '/admin/audit', label: 'Audit logs', icon: ScrollText },
  ],
};

// Re-exportado para uso futuro (iconos de tarjetas del dashboard)
export const ICON_CAPTURA = ClipboardList;