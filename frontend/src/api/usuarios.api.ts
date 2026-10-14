import { api } from './client';
import type { Rol } from '@/types';
import type { UsuarioItem } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

export interface ListarUsuariosParams {
  search?: string;
  rol?: string;
  carrera?: string;
  departamento?: string;
  semestre?: number;
  estado?: string;
  page?: number;
  limit?: number;
}

export interface NuevoUsuario {
  email: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno?: string;
  telefono: string;
  rol: Rol;
  estudiante?: { carrera: string; semestre: number };
  profesor?: { departamento: string; especialidad?: string };
  jefe?: { carrera: string };
}

export interface UsuarioCreado {
  id: string;
  email: string;
  matricula?: string;
  numeroEmpleado?: string;
  carrera?: string;
}

export interface EditarUsuario {
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  telefono?: string;
  activo?: boolean;
  /** Obligatorios al desactivar */
  motivo?: string;
  passwordConfirmacion?: string;
}

export interface ResumenUsuarios {
  simulacion: boolean;
  total: number;
  // vista previa
  validas?: number;
  conErrores?: number;
  errores: { fila: number; correo: string; mensaje: string }[] | number;
  vista?: { fila: number; correo: string; rol: string; nombre: string; carrera: string }[];
  // resultado real
  creados?: number;
  sinCorreo?: number;
  resultados?: { fila: number; correo: string; estado: string; mensaje?: string }[];
}

export const usuariosApi = {
  async listar(params: ListarUsuariosParams): Promise<Paginado<UsuarioItem>> {
    const { data } = await api.get<Paginado<UsuarioItem>>('/usuarios', { params });
    return data;
  },

  async crear(dto: NuevoUsuario): Promise<UsuarioCreado> {
    const { data } = await api.post<UsuarioCreado>('/usuarios', dto);
    return data;
  },

  async actualizar(id: string, dto: EditarUsuario) {
    const { data } = await api.patch(`/usuarios/${id}`, dto);
    return data;
  },

  async convertirProfesor(
    id: string,
    dto: { departamento: string; especialidad: string; motivo: string; passwordConfirmacion: string },
  ): Promise<{ message: string; email: string; numeroEmpleado: string; carreraLiberada: string }> {
    const { data } = await api.post(`/usuarios/${id}/convertir-profesor`, dto);
    return data;
  },

  async importar(csv: string, simular: boolean): Promise<ResumenUsuarios> {
    const { data } = await api.post<ResumenUsuarios>('/usuarios/importar', { csv, simular });
    return data;
  },
};