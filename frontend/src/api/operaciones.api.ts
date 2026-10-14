import { api } from './client';

export interface Confirmacion {
  motivo: string;
  passwordConfirmacion: string;
}

export interface CuentaBloqueada {
  id: string;
  email: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  bloqueado_hasta: string;
  roles: string | null;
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

  async cuentasBloqueadas(): Promise<CuentaBloqueada[]> {
    const { data } = await api.get<CuentaBloqueada[]>('/admin/operaciones/cuentas-bloqueadas');
    return data;
  },

  async desbloquear(dto: Confirmacion & { usuarioId: string }): Promise<{ message: string; email: string }> {
    const { data } = await api.post('/admin/operaciones/desbloquear', dto);
    return data;
  },

  async reiniciarPassword(
    dto: Confirmacion & { usuarioId: string },
  ): Promise<{ message: string; email: string }> {
    const { data } = await api.post('/admin/operaciones/reiniciar-password', dto);
    return data;
  },
};