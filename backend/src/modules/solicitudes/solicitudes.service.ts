import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { Where } from '../../common/utils/sql';
import { CreateSolicitudDto, ListSolicitudesQuery, ResolverSolicitudDto } from './dto/solicitudes.dto';

@Injectable()
export class SolicitudesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
  ) {}

  async crear(dto: CreateSolicitudDto, user: AuthUser, ip?: string) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO solicitudes (estudiante_id, tipo, asunto, descripcion)
             VALUES ($1,$2,$3,$4) RETURNING *`,
            [estudianteId, dto.tipo, dto.asunto, dto.descripcion ?? null],
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  async mias(user: AuthUser) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    const { rows } = await this.db.query(
      `SELECT id, tipo, asunto, descripcion, estatus, respuesta, resuelto_en, created_at
         FROM solicitudes WHERE estudiante_id = $1 ORDER BY created_at DESC`,
      [estudianteId],
    );
    return rows;
  }

  async cancelar(id: number, user: AuthUser, ip?: string) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `UPDATE solicitudes SET estatus = 'CANCELADA'
              WHERE id = $1 AND estudiante_id = $2 AND estatus = 'PENDIENTE'
          RETURNING id, estatus`,
            [id, estudianteId],
          );
          if (!rows[0]) {
            throw new NotFoundException('La solicitud no existe o ya no se puede cancelar');
          }
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  /** Bandeja de gestión (Jefe de carrera / Admin) */
  async listar(q: ListSolicitudesQuery) {
    const w = new Where();
    if (q.estatus) w.add('s.estatus = ?::estatus_solicitud', q.estatus);
    if (q.tipo) w.add('s.tipo = ?::tipo_solicitud', q.tipo);
    const { rows } = await this.db.query(
      `SELECT s.id, s.tipo, s.asunto, s.descripcion, s.estatus, s.respuesta, s.resuelto_en, s.created_at,
              e.id AS estudiante_id, e.matricula, (u.nombre || ' ' || u.apellido_paterno) AS estudiante
         FROM solicitudes s
         JOIN estudiantes e ON e.id = s.estudiante_id
         JOIN usuarios u    ON u.id = e.usuario_id
         ${w.sql}
     ORDER BY s.created_at DESC LIMIT 200`,
      w.params,
    );
    return rows;
  }

  resolver(id: number, dto: ResolverSolicitudDto, user: AuthUser, ip?: string) {
    if (dto.estatus === 'RECHAZADA' && !dto.respuesta?.trim()) {
      throw new BadRequestException('Indica el motivo del rechazo en "respuesta"');
    }
    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `UPDATE solicitudes
                SET estatus      = $1::estatus_solicitud,
                    respuesta    = COALESCE($2, respuesta),
                    resuelto_por = $3,
                    resuelto_en  = CASE WHEN $1::estatus_solicitud IN ('APROBADA','RECHAZADA')
                                        THEN NOW() ELSE NULL END
              WHERE id = $4 AND estatus IN ('PENDIENTE','EN_REVISION')
          RETURNING id, estatus, respuesta, resuelto_en`,
            [dto.estatus, dto.respuesta ?? null, user.userId, id],
          );
          if (!rows[0]) {
            throw new NotFoundException('La solicitud no existe o ya fue resuelta/cancelada');
          }
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}