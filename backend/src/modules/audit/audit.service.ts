import { Injectable, Logger } from '@nestjs/common';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { isIP } from 'net';
import { DatabaseService } from '../../database/database.service';
import { PaginationDto, paginar } from '../../common/dto/pagination.dto';
import { Where } from '../../common/utils/sql';

export const MODULOS_AUDIT: Record<string, string[]> = {
  usuarios: ['usuarios', 'roles_usuarios'],
  perfiles: ['estudiantes', 'profesores', 'jefes_carrera'],
  academico: ['grupos', 'inscripciones_grupos', 'materias'],
  calificaciones: ['calificaciones'],
  documentos: ['documentos', 'requerimientos_documento'],
  solicitudes: ['solicitudes'],
  operaciones: ['operaciones'],
};

/** Devuelve una IP válida para columnas INET, o '' */
export function normalizarIp(ip?: string): string {
  const v = (ip ?? '').replace(/^::ffff:/, '');
  return isIP(v) ? v : '';
}

export interface ContextoEvento {
  usuarioId?: string | null;
  email?: string | null;
  ip?: string;
  modulo?: string;
}

export class AuditQuery extends PaginationDto {
  @IsOptional() @IsIn(Object.keys(MODULOS_AUDIT)) modulo?: string;
  @IsOptional() @IsString() @MaxLength(63) tabla?: string;
  @IsOptional() @IsIn(['INSERT', 'UPDATE', 'DELETE']) accion?: string;
  @IsOptional() @IsUUID() usuarioId?: string;
  @IsOptional() @IsString() @MaxLength(100) registroId?: string;
  @IsOptional() @IsISO8601() desde?: string;
  @IsOptional() @IsISO8601() hasta?: string;
}

export class EventosQuery extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(40) modulo?: string;
  @IsOptional() @IsString() @MaxLength(40) evento?: string;
  @IsOptional() @IsISO8601() desde?: string;
  @IsOptional() @IsISO8601() hasta?: string;
}

@Injectable()
export class AuditService {
  private readonly log = new Logger('Auditoria');
  constructor(private readonly db: DatabaseService) {}

  /** Registra un evento de seguridad/negocio. Nunca lanza error. */
  async registrar(evento: string, detalle: Record<string, unknown> = {}, ctx: ContextoEvento = {}) {
    try {
      await this.db.query(
        `INSERT INTO eventos_seguridad (usuario_id, email, evento, modulo, ip, detalle)
         VALUES ($1, $2, $3, $4, NULLIF($5::text, '')::inet, $6::jsonb)`,
        [
          ctx.usuarioId ?? null, ctx.email ?? null, evento, ctx.modulo ?? 'general',
          normalizarIp(ctx.ip), JSON.stringify(detalle),
        ],
      );
    } catch (e: any) {
      this.log.error(`No se pudo registrar el evento ${evento}: ${e?.message}`);
    }
  }

  async listar(q: AuditQuery) {
    const w = new Where();
    if (q.modulo) w.add('a.tabla = ANY(?::text[])', MODULOS_AUDIT[q.modulo]);
    if (q.tabla) w.add('a.tabla = ?', q.tabla);
    if (q.accion) w.add('a.accion = ?::accion_auditoria', q.accion);
    if (q.usuarioId) w.add('a.usuario_id = ?', q.usuarioId);
    if (q.registroId) w.add('a.registro_id = ?', q.registroId);
    if (q.desde) w.add('a.created_at >= ?::timestamptz', q.desde);
    if (q.hasta) w.add('a.created_at <= ?::timestamptz', q.hasta);
    const { page, limit, offset } = paginar(q);

    const total = (
      await this.db.query(`SELECT COUNT(*)::int AS n FROM audit_logs a ${w.sql}`, w.params)
    ).rows[0].n;

    const { rows } = await this.db.query(
      `SELECT a.id, a.tabla, a.registro_id, a.accion, a.old_data, a.new_data,
              a.usuario_id, u.email AS usuario_email, a.ip_origen, a.created_at
         FROM audit_logs a
    LEFT JOIN usuarios u ON u.id = a.usuario_id
         ${w.sql}
     ORDER BY a.created_at DESC, a.id DESC
        LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
      [...w.params, limit, offset],
    );
    return { data: rows, total, page, limit };
  }

  async tablas() {
    const { rows } = await this.db.query(`SELECT DISTINCT tabla FROM audit_logs ORDER BY tabla`);
    return rows.map((r) => r.tabla);
  }

  async eventos(q: EventosQuery) {
    const w = new Where();
    if (q.modulo) w.add('modulo = ?', q.modulo);
    if (q.evento) w.add('evento = ?', q.evento);
    if (q.desde) w.add('created_at >= ?::timestamptz', q.desde);
    if (q.hasta) w.add('created_at <= ?::timestamptz', q.hasta);
    const { page, limit, offset } = paginar(q);

    const total = (
      await this.db.query(`SELECT COUNT(*)::int AS n FROM eventos_seguridad ${w.sql}`, w.params)
    ).rows[0].n;

    const { rows } = await this.db.query(
      `SELECT id, usuario_id, email, evento, modulo, host(ip) AS ip, detalle, created_at
         FROM eventos_seguridad ${w.sql}
     ORDER BY created_at DESC, id DESC
        LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
      [...w.params, limit, offset],
    );
    return { data: rows, total, page, limit };
  }

  async catalogoEventos() {
    const ev = await this.db.query(`SELECT DISTINCT evento FROM eventos_seguridad ORDER BY 1`);
    const mo = await this.db.query(
      `SELECT DISTINCT modulo FROM eventos_seguridad WHERE modulo IS NOT NULL ORDER BY 1`,
    );
    return { eventos: ev.rows.map((r) => r.evento), modulos: mo.rows.map((r) => r.modulo) };
  }
}