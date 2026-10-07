import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { PaginationDto, paginar } from '../../common/dto/pagination.dto';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet, Where } from '../../common/utils/sql';

export class ListEstudiantesQuery extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
}

export class UpdateEstudianteDto {
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @IsOptional() @IsInt() @Min(1) @Max(14) semestre?: number;
  @IsOptional() @IsIn(['ACTIVO', 'INACTIVO', 'EGRESADO', 'BAJA']) estatus?: string;
}

@Injectable()
export class EstudiantesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
  ) {}

  async listar(q: ListEstudiantesQuery, user: AuthUser) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const w = new Where();
    if (q.search) {
      w.add(
        `(e.matricula ILIKE ? OR (u.nombre || ' ' || u.apellido_paterno || ' ' || COALESCE(u.apellido_materno,'')) ILIKE ?)`,
        `%${q.search}%`,
      );
    }
    if (alcance) w.add(`e.carrera = ?`, alcance);       // el jefe solo ve su carrera
    else if (q.carrera) w.add(`e.carrera = ?`, q.carrera);
    const { page, limit, offset } = paginar(q);

    const total = (
      await this.db.query(
        `SELECT COUNT(*)::int AS n FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id ${w.sql}`,
        w.params,
      )
    ).rows[0].n;

    const { rows } = await this.db.query(
      `SELECT e.id, e.usuario_id, e.matricula, e.carrera, e.semestre, e.estatus,
              u.email, u.nombre, u.apellido_paterno, u.apellido_materno
         FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id
         ${w.sql}
     ORDER BY u.apellido_paterno, u.nombre
        LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
      [...w.params, limit, offset],
    );
    return { data: rows, total, page, limit };
  }

  /** Datos del Dashboard del estudiante */
  async miResumen(user: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT e.id, e.matricula, e.carrera, e.semestre, e.estatus,
              u.nombre, u.apellido_paterno,
              (SELECT ROUND(AVG(c.final), 2)
                 FROM inscripciones_grupos i JOIN calificaciones c ON c.inscripcion_id = i.id
                WHERE i.estudiante_id = e.id AND c.final IS NOT NULL) AS promedio,
              (SELECT COUNT(*)::int FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
                WHERE i.estudiante_id = e.id AND g.activo) AS materias_cursando,
              (SELECT COUNT(*)::int FROM documentos d
                WHERE d.estudiante_id = e.id AND d.estatus = 'PENDIENTE') AS documentos_pendientes,
              (SELECT COUNT(*)::int FROM solicitudes s
                WHERE s.estudiante_id = e.id AND s.estatus IN ('PENDIENTE','EN_REVISION')) AS solicitudes_abiertas
         FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id
        WHERE e.usuario_id = $1`,
      [user.userId],
    );
    if (!rows[0]) await this.perfiles.estudianteId(user.userId); // lanza 403 claro
    return rows[0];
  }

  async actualizar(id: number, dto: UpdateEstudianteDto, user: AuthUser, ip?: string) {
    const { sets, params } = buildSet(dto, {
      carrera: 'carrera',
      semestre: 'semestre',
      estatus: 'estatus',
    });
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');
    params.push(id);

    return this.db
      .transaction(
        async (c) => {
          const res = await c.query(
            `UPDATE estudiantes SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params,
          );
          if (!res.rows[0]) throw new NotFoundException('Estudiante no encontrado');
          return res.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}