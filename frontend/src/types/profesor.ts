export interface GrupoProfesor {
  id: number;
  clave: string;
  materia: string;
  materia_id: number | null;
  materia_semestre: number | null;
  carrera: string;
  periodo: string;
  cupo_maximo: number;
  activo: boolean;
  profesor_id: number | null;
  profesor_nombre: string | null;
  inscritos: number;
}

export interface AlumnoGrupo {
  estudiante_id: number;
  matricula: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  email: string;
  inscripcion_id: number;
  calificacion_id: number | null;
  parcial_1: number | null;
  parcial_2: number | null;
  parcial_3: number | null;
  parcial_4: number | null;
  parcial_5: number | null;
  final: number | null;
  observaciones: string | null;
}