import type { Rol } from '@/types';

export interface UsuarioItem {
  id: string;
  email: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  telefono: string | null;
  activo: boolean;
  ultimo_login: string | null;
  created_at: string;
  roles: Rol[];
  carrera_jefe: string | null;
  bloqueado: boolean;
  carrera: string | null;
  departamento: string | null;
  semestre: number | null;
  estudiante_id: number | null;
  estudiante_estatus: string | null;
  numero: string | null; // no. de control (estudiante) o no. de empleado (profesor)
}

export interface RolItem {
  id: number;
  codigo: Rol;
  nombre: string;
  descripcion: string | null;
  permisos: string[];
  usuarios: number;
}

export interface PermisoItem {
  id: number;
  codigo: string;
  modulo: string;
  descripcion: string | null;
}

export type AccionAudit = 'INSERT' | 'UPDATE' | 'DELETE';

export interface AuditLog {
  id: string; // BIGINT: pg lo entrega como string
  tabla: string;
  registro_id: string | null;
  accion: AccionAudit;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  usuario_id: string | null;
  usuario_email: string | null;
  ip_origen: string | null;
  created_at: string;
}
export interface EventoSeguridad {
  id: string; // BIGINT: pg lo entrega como string
  usuario_id: string | null;
  email: string | null;
  evento: string;
  modulo: string | null;
  ip: string | null;
  detalle: Record<string, unknown> | null;
  created_at: string;
}
 