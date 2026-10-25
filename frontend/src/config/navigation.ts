import {
  BookOpen, CalendarCheck, ClipboardList, FileText, FileUp, GraduationCap, Inbox, KeyRound, Layers,
  LayoutDashboard, Library, LockKeyhole, LucideIcon, PenLine, ScrollText, UserCog, UserPlus, Users,
} from 'lucide-react';
import type { Rol } from '@/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Encabezado de sección en el menú (se muestra cuando cambia) */
  grupo?: string;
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
    { to: '/profesor/solicitudes', label: 'Revisiones', icon: Inbox },
  ],
  JEFE_CARRERA: [
    { to: '/jefe-carrera/profesores', label: 'Profesores', icon: UserCog },
    { to: '/jefe-carrera/reticula', label: 'Retícula', icon: Library },
    { to: '/jefe-carrera/grupos', label: 'Grupos', icon: Layers },
    { to: '/jefe-carrera/asignacion', label: 'Asignación de alumnos', icon: UserPlus },
    { to: '/jefe-carrera/solicitudes', label: 'Solicitudes', icon: Inbox },
    { to: '/jefe-carrera/importar-alumnos', label: 'Importar alumnos', icon: FileUp },
  ],
  ADMIN: [
    { to: '/admin/usuarios', label: 'Usuarios', icon: Users, grupo: 'Cuentas' },
    { to: '/admin/bloqueadas', label: 'Cuentas bloqueadas', icon: LockKeyhole, grupo: 'Cuentas' },
    { to: '/admin/periodos', label: 'Cierre de periodo', icon: CalendarCheck, grupo: 'Académico' },
    { to: '/admin/calificaciones', label: 'Corrección de calificaciones', icon: PenLine, grupo: 'Académico' },
    { to: '/admin/roles', label: 'Roles y permisos', icon: KeyRound, grupo: 'Seguridad' },
    { to: '/admin/audit', label: 'Auditoría', icon: ScrollText, grupo: 'Seguridad' },
  ],
};

// Re-exportado para uso futuro (iconos de tarjetas del dashboard)
export const ICON_CAPTURA = ClipboardList;