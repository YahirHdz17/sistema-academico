export type Rol = 'ESTUDIANTE' | 'PROFESOR' | 'JEFE_CARRERA' | 'ADMIN';

/** Usuario ya normalizado para la UI */
export interface User {
  id: string;
  email: string;
  nombre: string; // nombre + apellido paterno
  roles: Rol[];
  permisos: string[];
  carrera: string | null;
  debeCambiarPassword: boolean;
}

/** Respuestas crudas del backend */
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; nombre: string; roles: Rol[]; debeCambiarPassword: boolean };
}

export interface MeResponse {
  id: string;
  email: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  telefono: string | null;
  roles: Rol[];
  permisos: string[];
  carrera: string | null; // carrera del jefe
  debe_cambiar_password: boolean;
  estudiante: { numero_control: string; carrera: string; semestre: number } | null;
  profesor: { numero_empleado: string; departamento: string | null; especialidad: string | null } | null;
}