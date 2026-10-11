import { api } from './client';
import type { AuditLog, EventoSeguridad } from '@/types/admin';
import type { Paginado } from '@/types/jefe';

export interface AuditParams {
  modulo?: string;
  tabla?: string;
  accion?: string;
  usuarioId?: string;
  registroId?: string;
  desde?: string;
  hasta?: string;
  page?: number;
  limit?: number;
}

export interface EventosParams {
  modulo?: string;
  evento?: string;
  desde?: string;
  hasta?: string;
  page?: number;
  limit?: number;
}

export interface CatalogoEventos {
  eventos: string[];
  modulos: string[];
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

  /** Eventos de seguridad (login, bloqueos, cambios de contraseña...) */
  async eventos(params: EventosParams): Promise<Paginado<EventoSeguridad>> {
    const { data } = await api.get<Paginado<EventoSeguridad>>('/audit/eventos', { params });
    return data;
  },

  /** Valores disponibles para los filtros del visor de eventos */
  async catalogo(): Promise<CatalogoEventos> {
    const { data } = await api.get<CatalogoEventos>('/audit/catalogo');
    return data;
  },
};