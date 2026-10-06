import { api } from './client';
import type { AuditLog } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

export interface AuditParams {
  tabla?: string;
  accion?: string;
  usuarioId?: string;
  registroId?: string;
  desde?: string;
  hasta?: string;
  page?: number;
  limit?: number;
}

export const auditApi = {
  async listar(params: AuditParams): Promise<Paginado<AuditLog>> {
    const { data } = await api.get<Paginado<AuditLog>>('/audit', { params });
    return data;
  },

  async tablas(): Promise<string[]> {
    const { data } = await api.get<string[]>('/audit/tablas');
    return data;
  },
};