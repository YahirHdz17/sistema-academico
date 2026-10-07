export type Rol = 'ESTUDIANTE' | 'PROFESOR' | 'JEFE_CARRERA' | 'ADMIN';

/** Usuario ya normalizado para la UI */
export interface User {
  id: string;
  email: string;
  nombre: string; // nombre + apellido paterno
  roles: Rol[];
  permisos: string[];
  carrera: string | null;
}

/** Respuestas crudas del backend */
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; nombre: string; roles: Rol[] };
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
  carrera: string | null;
}