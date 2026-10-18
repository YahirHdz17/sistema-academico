export interface Paginado<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ProfesorItem {
  id: number;
  usuario_id: string;
  numero_empleado: string;
  departamento: string | null;
  especialidad: string | null;
  activo: boolean;
  email: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  grupos_activos: number;
}

export interface EstudianteItem {
  id: number;
  usuario_id: string;
  matricula: string;
  carrera: string;
  semestre: number;
  estatus: string;
  email: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  /** Solo cuando se consulta con grupoId */
  ya_inscrito?: boolean;
  puede_inscribirse?: boolean;
  motivo?: string | null;
}

export interface Materia {
  id: number;
  carrera: string;
  nombre: string;
  semestre: number;
  grupos: number;
}