import { api } from './client';

export interface Confirmacion {
  motivo: string;
  passwordConfirmacion: string;
}

export const operacionesApi = {
  async cerrarPeriodo(dto: Confirmacion & { periodo: string }): Promise<{ periodo: string; gruposCerrados: number }> {
    const { data } = await api.post('/admin/operaciones/cerrar-periodo', dto);
    return data;
  },

  async limpiarCalificacion(dto: Confirmacion & { calificacionId: number }): Promise<{ message: string; id: number }> {
    const { data } = await api.post('/admin/operaciones/limpiar-calificacion', dto);
    return data;
  },

  async reiniciarPassword(
    dto: Confirmacion & { usuarioId: string; nuevaPassword: string },
  ): Promise<{ message: string; email: string }> {
    const { data } = await api.post('/admin/operaciones/reiniciar-password', dto);
    return data;
  },
};