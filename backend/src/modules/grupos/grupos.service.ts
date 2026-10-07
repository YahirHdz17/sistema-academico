import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet, Where } from '../../common/utils/sql';
import { CreateGrupoDto, ListGruposQuery, UpdateGrupoDto } from './dto/grupos.dto';

const BASE = `
  SELECT g.id, g.clave, g.materia, g.carrera, g.periodo, g.cupo_maximo, g.activo, g.profesor_id,
         (u.nombre || ' ' || u.apellido_paterno) AS profesor_nombre,
         (SELECT COUNT(*)::int FROM inscripciones_grupos i WHERE i.grupo_id = g.id) AS inscritos
    FROM grupos g
LEFT JOIN profesores p ON p.id = g.profesor_id
LEFT JOIN usuarios u   ON u.id = p.usuario_id`;

const MAP_UPDATE = {
  clave: 'clave',
  materia: 'materia',
  carrera: 'carrera',
  periodo: 'periodo',
  profesorId: 'profesor_id',
  cupoMaximo: 'cupo_maximo',
  activo: 'activo',
};

@Injectable()
export class GruposService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
  ) {}

  async listar(q: ListGruposQuery, user: AuthUser) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const w = new Where();
    if (q.periodo) w.add('g.periodo = ?', q.periodo);
    if (alcance) w.add('g.carrera = ?', alcance);
    else if (q.carrera) w.add('g.carrera = ?', q.carrera);
    if (q.profesorId) w.add('g.profesor_id = ?', q.profesorId);
    if (q.activo) w.add('g.activo = ?', q.activo === 'true');
    const { rows } = await this.db.query(
      `${BASE} ${w.sql} ORDER BY g.periodo DESC, g.materia, g.clave`,
      w.params,
    );
    return rows;
  }

  async misGrupos(user: AuthUser) {
    const profesorId = await this.perfiles.profesorId(user.userId);
    const { rows } = await this.db.query(
      `${BASE} WHERE g.profesor_id = $1 ORDER BY g.activo DESC, g.periodo DESC, g.materia`,
      [profesorId],
    );
    return rows;
  }

  private async validarProfesor(profesorId: number) {
    const { rows } = await this.db.query(`SELECT 1 FROM profesores WHERE id = $1 AND activo`, [profesorId]);
    if (!rows.length) throw new BadRequestException('El profesor no existe o está dado de baja');
  }

  private async validarCarrera(carrera: string) {
    const { rows } = await this.db.query(`SELECT 1 FROM carreras WHERE nombre = $1`, [carrera]);
    if (!rows.length) throw new BadRequestException('La carrera no existe en el catálogo');
  }

  async crear(dto: CreateGrupoDto, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);
    if (alcance) dto = { ...dto, carrera: alcance }; // el jefe solo crea grupos de su carrera
    else await this.validarCarrera(dto.carrera);
    if (dto.profesorId) await this.validarProfesor(dto.profesorId);

    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO grupos (clave, materia, carrera, periodo, profesor_id, cupo_maximo, creado_por)
             VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
            [dto.clave, dto.materia, dto.carrera, dto.periodo,
             dto.profesorId ?? null, dto.cupoMaximo ?? 40, user.userId],
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505') {
          throw new ConflictException('Ya existe un grupo con esa clave en ese periodo');
        }
        return mapDbError(e);
      });
  }

  async actualizar(id: number, dto: UpdateGrupoDto, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const actual = await this.db.query(`SELECT carrera FROM grupos WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw new NotFoundException('Grupo no encontrado');

    if (alcance) {
      if (actual.rows[0].carrera !== alcance) throw new ForbiddenException('Este grupo pertenece a otra carrera');
      if (dto.carrera && dto.carrera !== alcance) {
        throw new ForbiddenException('No puedes mover el grupo a otra carrera');
      }
    } else if (dto.carrera) {
      await this.validarCarrera(dto.carrera);
    }

    if (dto.profesorId) await this.validarProfesor(dto.profesorId);
    if (dto.cupoMaximo !== undefined) {
      const n = await this.db.query(
        `SELECT COUNT(*)::int AS n FROM inscripciones_grupos WHERE grupo_id = $1`,
        [id],
      );
      if (n.rows[0].n > dto.cupoMaximo) {
        throw new BadRequestException('El cupo no puede ser menor a los alumnos ya inscritos');
      }
    }

    const { sets, params } = buildSet(dto, MAP_UPDATE);
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');
    params.push(id);

    return this.db
      .transaction(
        async (c) => {
          const res = await c.query(
            `UPDATE grupos SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params,
          );
          if (!res.rows[0]) throw new NotFoundException('Grupo no encontrado');
          return res.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  /** Lista de alumnos con sus calificaciones (Profesor, Jefe de su carrera y Admin) */
  async alumnos(grupoId: number, user: AuthUser) {
    await this.perfiles.assertAccesoGrupo(grupoId, user);
    const { rows } = await this.db.query(
      `SELECT e.id AS estudiante_id, e.matricula, u.nombre, u.apellido_paterno, u.apellido_materno,
              u.email, i.id AS inscripcion_id, c.id AS calificacion_id,
                            c.parcial_1, c.parcial_2, c.parcial_3, c.parcial_4, c.parcial_5,
              c.final, c.observaciones
         FROM inscripciones_grupos i
         JOIN estudiantes e ON e.id = i.estudiante_id
         JOIN usuarios u    ON u.id = e.usuario_id
    LEFT JOIN calificaciones c ON c.inscripcion_id = i.id
        WHERE i.grupo_id = $1
     ORDER BY u.apellido_paterno, u.nombre`,
      [grupoId],
    );
    return rows;
  }

  /** Inscribe al alumno y crea su fila de calificaciones (vacía) en la misma transacción */
  async asignarAlumno(grupoId: number, estudianteId: number, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);

    return this.db
      .transaction(
        async (c) => {
          const g = await c.query(
            `SELECT cupo_maximo, activo, carrera FROM grupos WHERE id = $1 FOR UPDATE`,
            [grupoId],
          );
          if (!g.rows[0]) throw new NotFoundException('Grupo no encontrado');
          if (!g.rows[0].activo) throw new BadRequestException('El grupo está cerrado');

          const e = await c.query(`SELECT estatus, carrera FROM estudiantes WHERE id = $1`, [estudianteId]);
          if (!e.rows[0]) throw new NotFoundException('Estudiante no encontrado');
          if (e.rows[0].estatus !== 'ACTIVO') throw new BadRequestException('El estudiante no está activo');

          if (alcance) {
            if (g.rows[0].carrera !== alcance) {
              throw new ForbiddenException('Este grupo pertenece a otra carrera');
            }
            if (e.rows[0].carrera !== alcance) {
              throw new ForbiddenException('El alumno no pertenece a tu carrera');
            }
          }

          const n = await c.query(
            `SELECT COUNT(*)::int AS n FROM inscripciones_grupos WHERE grupo_id = $1`,
            [grupoId],
          );
          if (n.rows[0].n >= g.rows[0].cupo_maximo) throw new ConflictException('Cupo lleno');

          const ins = await c.query(
            `INSERT INTO inscripciones_grupos (grupo_id, estudiante_id, asignado_por)
             VALUES ($1,$2,$3) RETURNING id`,
            [grupoId, estudianteId, user.userId],
          );
          await c.query(`INSERT INTO calificaciones (inscripcion_id) VALUES ($1)`, [ins.rows[0].id]);
          return { inscripcionId: ins.rows[0].id };
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505') {
          throw new ConflictException('El alumno ya está inscrito en este grupo');
        }
        return mapDbError(e);
      });
  }

  async quitarAlumno(grupoId: number, estudianteId: number, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);

    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `SELECT i.id, g.carrera,
                                        COALESCE(c.parcial_1 IS NOT NULL OR c.parcial_2 IS NOT NULL
                          OR c.parcial_3 IS NOT NULL OR c.parcial_4 IS NOT NULL
                          OR c.parcial_5 IS NOT NULL OR c.final IS NOT NULL, FALSE) AS con_notas               FROM inscripciones_grupos i
               JOIN grupos g ON g.id = i.grupo_id
          LEFT JOIN calificaciones c ON c.inscripcion_id = i.id
              WHERE i.grupo_id = $1 AND i.estudiante_id = $2`,
            [grupoId, estudianteId],
          );
          if (!r.rows[0]) throw new NotFoundException('El alumno no está inscrito en el grupo');
          if (alcance && r.rows[0].carrera !== alcance) {
            throw new ForbiddenException('Este grupo pertenece a otra carrera');
          }
          if (r.rows[0].con_notas) {
            throw new ConflictException(
              'El alumno ya tiene calificaciones; un administrador debe limpiarlas (operación condicionada)',
            );
          }
          await c.query(`DELETE FROM inscripciones_grupos WHERE id = $1`, [r.rows[0].id]);
          return { message: 'Alumno retirado del grupo' };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}