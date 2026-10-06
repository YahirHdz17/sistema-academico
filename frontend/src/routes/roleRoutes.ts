import type { Rol } from '@/types';

/** Si el usuario tiene varios roles, se usa el de mayor prioridad como página de inicio */
export const ROLE_PRIORITY: Rol[] = ['ADMIN', 'JEFE_CARRERA', 'PROFESOR', 'ESTUDIANTE'];

export const ROLE_HOME: Record<Rol, string> = {
  ESTUDIANTE: '/estudiante/dashboard',
  PROFESOR: '/profesor/grupos',
  JEFE_CARRERA: '/jefe-carrera/profesores',
  ADMIN: '/admin/usuarios',
};

export const ROLE_LABEL: Record<Rol, string> = {
  ESTUDIANTE: 'Estudiante',
  PROFESOR: 'Profesor',
  JEFE_CARRERA: 'Jefe de Carrera',
  ADMIN: 'Administrador',
};

export function homeFor(roles: Rol[]): string {
  const rol = ROLE_PRIORITY.find((r) => roles.includes(r));
  return rol ? ROLE_HOME[rol] : '/no-autorizado';
}