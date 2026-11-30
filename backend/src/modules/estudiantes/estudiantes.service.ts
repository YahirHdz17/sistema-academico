import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { DatabaseService } from "../../database/database.service";
import { PerfilesService } from "../perfiles/perfiles.service";
import { AuthUser } from "../../common/interfaces/auth.interfaces";
import { PaginationDto, paginar } from "../../common/dto/pagination.dto";
import { mapDbError } from "../../common/utils/db-errors";
import { buildSet, Where } from "../../common/utils/sql";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Type } from "class-transformer";
import { exigirConfirmacion } from "../../common/utils/confirmacion";
import { AuditService, normalizarIp } from "../audit/audit.service";

export class ListEstudiantesQuery extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  /** Si se indica, cada alumno trae puede_inscribirse y el motivo si no puede */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) grupoId?: number;
}

export class UpdateEstudianteDto {
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @IsOptional() @IsInt() @Min(1) @Max(14) semestre?: number;
  @IsOptional()
  @IsIn(["ACTIVO", "INACTIVO", "EGRESADO", "BAJA"])
  estatus?: string;

  /** Obligatorios al cambiar el estatus */
  @IsOptional() @IsString() @MaxLength(500) motivo?: string;
  @IsOptional() @IsString() @MaxLength(128) passwordConfirmacion?: string;
}

@Injectable()
export class EstudiantesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
    private readonly audit: AuditService,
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
    if (alcance) w.add(`e.carrera = ?`, alcance); // el jefe solo ve su carrera
    else if (q.carrera) w.add(`e.carrera = ?`, q.carrera);
    const { page, limit, offset } = paginar(q);

    const total = (
      await this.db.query(
        `SELECT COUNT(*)::int AS n FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id ${w.sql}`,
        w.params,
      )
    ).rows[0].n;

    // Datos del grupo para decidir quién puede inscribirse
    let grupo: {
      carrera: string; activo: boolean; semestre: number | null;
      materia_id: number | null; materia: string;
    } | null = null;
    if (q.grupoId) {
      const g = await this.db.query(
        `SELECT g.carrera, g.activo, g.materia_id, g.materia, m.semestre
           FROM grupos g LEFT JOIN materias m ON m.id = g.materia_id WHERE g.id = $1`,
        [q.grupoId],
      );
      if (!g.rows[0]) throw new NotFoundException('Grupo no encontrado');
      if (alcance && g.rows[0].carrera !== alcance) {
        throw new ForbiddenException('Este grupo pertenece a otra carrera');
      }
      grupo = g.rows[0];
    }

    const yaInscrito = q.grupoId
      ? `EXISTS (SELECT 1 FROM inscripciones_grupos i WHERE i.grupo_id = $${w.params.length + 3} AND i.estudiante_id = e.id)`
      : 'FALSE';
    const params: unknown[] = [...w.params, limit, offset];
    if (q.grupoId) params.push(q.grupoId);

    const { rows: crudas } = await this.db.query(
      `SELECT e.id, e.usuario_id, e.matricula, e.carrera, e.semestre, e.estatus,
              u.email, u.nombre, u.apellido_paterno, u.apellido_materno,
              ${yaInscrito} AS ya_inscrito
         FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id
         ${w.sql}
     ORDER BY u.apellido_paterno, u.nombre
        LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
      params,
    );

    // Alumnos que ya aprobaron la materia del grupo
    let aprobados = new Set<number>();
    if (grupo && crudas.length) {
      const a = await this.db.query(
        `SELECT DISTINCT estudiante_id FROM kardex_historial
          WHERE estudiante_id = ANY($1::int[]) AND (materia_id = $2 OR lower(materia) = lower($3))`,
        [crudas.map((r: { id: number }) => r.id), grupo.materia_id, grupo.materia],
      );
      aprobados = new Set(a.rows.map((x: { estudiante_id: number }) => x.estudiante_id));
    }

    const rows = crudas.map((r: any) => {
      if (!grupo) return r;
      let motivo: string | null = null;
      if (r.ya_inscrito) motivo = 'Ya está inscrito en este grupo';
      else if (aprobados.has(r.id)) motivo = 'Ya aprobó esta materia';
      else if (r.estatus !== 'ACTIVO') motivo = `El alumno está en estatus ${r.estatus}`;
      else if (grupo.semestre !== null && r.semestre < grupo.semestre) {
        motivo = `Cursa ${r.semestre}° semestre y la materia es de ${grupo.semestre}° semestre`;
      }
      return { ...r, puede_inscribirse: motivo === null, motivo };
    });
    return { data: rows, total, page, limit };
  }

  /** Datos del Dashboard del estudiante */
  async miResumen(user: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT e.id, e.matricula, e.carrera, e.semestre, e.estatus,
              u.nombre, u.apellido_paterno,
              (SELECT ROUND(AVG(k.final), 2) FROM kardex_historial k WHERE k.estudiante_id = e.id) AS promedio,
              (SELECT COUNT(*)::int FROM kardex_historial k WHERE k.estudiante_id = e.id) AS materias_aprobadas,
              (SELECT COUNT(*)::int FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
                WHERE i.estudiante_id = e.id AND g.activo) AS materias_cursando,
              (SELECT COUNT(*)::int FROM materias m
                WHERE m.carrera = e.carrera
                  AND NOT EXISTS (SELECT 1 FROM kardex_historial k WHERE k.estudiante_id = e.id
                                   AND (k.materia_id = m.id OR lower(k.materia) = lower(m.nombre)))
                  AND NOT EXISTS (SELECT 1 FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
                                   WHERE i.estudiante_id = e.id AND g.activo
                                     AND (g.materia_id = m.id OR lower(g.materia) = lower(m.nombre)))
              ) AS materias_pendientes,
              (SELECT COUNT(*)::int FROM solicitudes s
                WHERE s.estudiante_id = e.id AND s.estatus IN ('PENDIENTE','EN_REVISION')) AS solicitudes_abiertas
         FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id
        WHERE e.usuario_id = $1`,
      [user.userId],
    );
    if (!rows[0]) await this.perfiles.estudianteId(user.userId); // lanza 403 claro
    const r = rows[0];
    return {
      ...r,
      cambio_institucion: r.semestre >= 12 && r.materias_pendientes > 0,
    };
  }

  async actualizar(
    id: number,
    dto: UpdateEstudianteDto,
    user: AuthUser,
    ip?: string,
  ) {
    const { sets, params } = buildSet(dto, {
      carrera: "carrera",
      semestre: "semestre",
      estatus: "estatus",
    });
    if (!sets.length)
      throw new BadRequestException("No hay campos para actualizar");
    params.push(id);

    // Cambiar el estatus (baja, egreso, reactivación) es una acción condicionada
    const motivo =
      dto.estatus !== undefined
        ? await exigirConfirmacion(
            this.db,
            user,
            dto.motivo,
            dto.passwordConfirmacion,
          )
        : undefined;

    const res = await this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE estudiantes SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`,
            params,
          );
          if (!r.rows[0])
            throw new NotFoundException("Estudiante no encontrado");
          return r.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    if (motivo) {
      await this.audit.registrar(
        "ESTUDIANTE_ESTATUS_CAMBIADO",
        { estudianteId: id, estatus: dto.estatus, motivo },
        {
          usuarioId: user.userId,
          email: user.email,
          ip: normalizarIp(ip),
          modulo: "perfiles",
        },
      );
    }
    return res;
  }
}
