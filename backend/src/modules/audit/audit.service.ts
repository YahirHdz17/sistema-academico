import { Injectable } from '@nestjs/common';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { DatabaseService } from '../../database/database.service';
import { PaginationDto, paginar } from '../../common/dto/pagination.dto';
import { Where } from '../../common/utils/sql';

export class AuditQuery extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(63) tabla?: string;
  @IsOptional() @IsIn(['INSERT', 'UPDATE', 'DELETE']) accion?: string;
  @IsOptional() @IsUUID() usuarioId?: string;
  @IsOptional() @IsString() @MaxLength(100) registroId?: string;
  @IsOptional() @IsISO8601() desde?: string;
  @IsOptional() @IsISO8601() hasta?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async listar(q: AuditQuery) {
    const w = new Where();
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
}