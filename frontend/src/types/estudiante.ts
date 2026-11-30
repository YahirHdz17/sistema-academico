export interface ResumenEstudiante {
  id: number;
  matricula: string;
  carrera: string;
  semestre: number;
  estatus: string;
  nombre: string;
  apellido_paterno: string;
  promedio: number | null;
  materias_cursando: number;
  documentos_pendientes: number;
  solicitudes_abiertas: number;
  materias_aprobadas: number;
  cambio_institucion: boolean;

}

export interface CalificacionKardex {
  grupo_id: number;
  clave: string;
  materia: string;
  periodo: string;
  grupo_activo: boolean;
  parcial_1: number | null;
  parcial_2: number | null;
  parcial_3: number | null;
  parcial_4: number | null;
  parcial_5: number | null;
  final: number | null;
  observaciones: string | null;
  en_curso: boolean;
}

export interface Documento {
  id: number;
  tipo: string;
  nombre_original: string;
  mime_type: string;
  tamano_bytes: number;
  estatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  comentarios: string | null;
  created_at: string;
}

export interface Solicitud {
  id: number;
  tipo: string;
  asunto: string;
  descripcion: string | null;
  estatus: 'PENDIENTE' | 'EN_REVISION' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA';
  respuesta: string | null;
  resuelto_en: string | null;
  created_at: string;
  grupo_id: number | null;
  grupo_clave: string | null;
  grupo_materia: string | null;
  documento_id: number | null;
}