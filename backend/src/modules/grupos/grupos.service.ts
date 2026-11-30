import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet, Where } from '../../common/utils/sql';
import { CreateGrupoDto, ListGruposQuery, UpdateGrupoDto } from './dto/grupos.dto';
import { PeriodosService } from '../periodos/periodos.service';
// constructor(..., private readonly periodos: PeriodosService)

const BASE = `
  SELECT g.id, g.clave, g.materia, g.materia_id, m.semestre AS materia_semestre,
         g.carrera, g.periodo, g.cupo_maximo, g.activo, g.profesor_id,
         (u.nombre || ' ' || u.apellido_paterno) AS profesor_nombre,
         (SELECT COUNT(*)::int FROM inscripciones_grupos i WHERE i.grupo_id = g.id) AS inscritos
    FROM grupos g
LEFT JOIN profesores p ON p.id = g.profesor_id
LEFT JOIN usuarios u   ON u.id = p.usuario_id
LEFT JOIN materias m   ON m.id = g.materia_id`;

/** Año descendente y, dentro del año, AGO-DIC antes que ENE-JUN (los periodos viejos van al final) */
const ORDEN_PERIODO = `substring(g.periodo from '\\d{4}$')::int DESC NULLS LAST, (g.periodo LIKE 'AGO-DIC%') DESC`;

const MAP_UPDATE = {
  materiaId: 'materia_id',
  carrera: 'carrera',
  profesorId: 'profesor_id',
  cupoMaximo: 'cupo_maximo',
  activo: 'activo',
};

@Injectable()
export class GruposService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
    private readonly periodos: PeriodosService,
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
      `${BASE} ${w.sql} ORDER BY ${ORDEN_PERIODO}, g.materia, g.clave`,
      w.params,
    );
    return rows;
  }

  async misGrupos(user: AuthUser) {
    const profesorId = await this.perfiles.profesorId(user.userId);
    const { rows } = await this.db.query(
      `${BASE} WHERE g.profesor_id = $1 ORDER BY g.activo DESC, ${ORDEN_PERIODO}, g.materia`,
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

  /** La materia debe existir y ser de la carrera del grupo */
  private async materiaDeCarrera(materiaId: number, carrera: string) {
    const { rows } = await this.db.query<{ id: number; nombre: string; carrera: string }>(
      `SELECT id, nombre, carrera FROM materias WHERE id = $1`,
      [materiaId],
    );
    if (!rows[0]) throw new BadRequestException('La materia no existe en la retícula');
    if (rows[0].carrera !== carrera) {
      throw new BadRequestException('La materia no pertenece a la retícula de esta carrera');
    }
    return rows[0];
  }

  async crear(dto: CreateGrupoDto, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);
    let carrera: string;
    if (alcance) {
      carrera = alcance; // el jefe solo crea grupos de su carrera
    } else {
      if (!dto.carrera) throw new BadRequestException('Indica la carrera');
      await this.validarCarrera(dto.carrera);
      carrera = dto.carrera;
    }
    const materia = await this.materiaDeCarrera(dto.materiaId, carrera);
    const periodo = await this.periodos.activoOrFail();
    if (dto.profesorId) await this.validarProfesor(dto.profesorId);

    return this.db
      .transaction(
        async (c) => {
          // La clave (5 dígitos) se asigna sola: un candado por periodo evita claves repetidas
          await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`clave:${periodo.nombre}`]);          const sig = await c.query(
            `SELECT COALESCE(MAX(CASE WHEN clave ~ '^[0-9]{5}$' THEN clave::int END), 0) + 1 AS n
               FROM grupos WHERE periodo = $1`,
               [periodo.nombre],
          );
          if (sig.rows[0].n > 99999) throw new ConflictException('Ya no hay claves disponibles en este periodo');
          const clave = String(sig.rows[0].n).padStart(5, '0');

          const { rows } = await c.query(
            `INSERT INTO grupos (clave, materia, materia_id, carrera, periodo, profesor_id, cupo_maximo, creado_por)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
            [clave, materia.nombre, materia.id, carrera, periodo.nombre,
             dto.profesorId ?? null, dto.cupoMaximo ?? 40, user.userId],
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505') {
          throw new ConflictException('Se generó una clave repetida. Intenta de nuevo.');
        }
        return mapDbError(e);
      });
  }

  async actualizar(id: number, dto: UpdateGrupoDto, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const actual = await this.db.query(`SELECT carrera, periodo FROM grupos WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw new NotFoundException('Grupo no encontrado');

    const vigente = await this.periodos.activo();
    if (!vigente || actual.rows[0].periodo !== vigente.nombre) {
      throw new ConflictException('Este grupo pertenece a un periodo cerrado y ya no se puede modificar');
    }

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

    // Cambiar de materia: debe ser de la carrera del grupo y el grupo no debe tener alumnos
    if (dto.materiaId !== undefined) {
      const carreraFinal = dto.carrera ?? actual.rows[0].carrera;
      const materia = await this.materiaDeCarrera(dto.materiaId, carreraFinal);
      const insc = await this.db.query(
        `SELECT COUNT(*)::int AS n FROM inscripciones_grupos WHERE grupo_id = $1`,
        [id],
      );
      if (insc.rows[0].n > 0) {
        throw new ConflictException('No puedes cambiar la materia de un grupo que ya tiene alumnos inscritos');
      }
      params.push(materia.nombre);
      sets.push(`materia = $${params.length}`);
    }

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
              `SELECT g.cupo_maximo, g.activo, g.carrera, g.materia_id, g.materia, g.periodo,
               m.semestre AS semestre_materia
               FROM grupos g LEFT JOIN materias m ON m.id = g.materia_id
               WHERE g.id = $1 FOR UPDATE OF g`,
            [grupoId],
          );
          if (!g.rows[0]) throw new NotFoundException('Grupo no encontrado');
          if (!g.rows[0].activo) throw new BadRequestException('El grupo está cerrado');

          const e = await c.query(
            `SELECT estatus, carrera, semestre FROM estudiantes WHERE id = $1`,
            [estudianteId],
          );
          if (!e.rows[0]) throw new NotFoundException('Estudiante no encontrado');
          if (e.rows[0].estatus !== 'ACTIVO') throw new BadRequestException('El estudiante no está activo');

          // Regla de semestre: solo materias de su semestre o de uno anterior
                    const vigente = await this.periodos.activo();
          if (!vigente || g.rows[0].periodo !== vigente.nombre) {
            throw new BadRequestException('El grupo no pertenece al periodo vigente');
          }

          // Materia ya aprobada: no se puede volver a inscribir
          const aprobada = await c.query(
            `SELECT 1 FROM kardex_historial
              WHERE estudiante_id = $1 AND (materia_id = $2 OR lower(materia) = lower($3)) LIMIT 1`,
            [estudianteId, g.rows[0].materia_id, g.rows[0].materia],
          );
          if (aprobada.rowCount) {
            throw new ConflictException('El alumno ya aprobó esta materia y no puede volver a inscribirla');
          }

          // Ya la cursa en otro grupo activo
          const cursando = await c.query(
            `SELECT 1 FROM inscripciones_grupos i JOIN grupos x ON x.id = i.grupo_id
              WHERE i.estudiante_id = $1 AND x.activo AND x.id <> $4
                AND (x.materia_id = $2 OR lower(x.materia) = lower($3)) LIMIT 1`,
            [estudianteId, g.rows[0].materia_id, g.rows[0].materia, grupoId],
          );
          if (cursando.rowCount) throw new ConflictException('El alumno ya cursa esta materia en otro grupo');


          const semMateria = g.rows[0].semestre_materia as number | null;
          if (semMateria !== null && e.rows[0].semestre < semMateria) {
            throw new BadRequestException(
              `El alumno cursa ${e.rows[0].semestre}° semestre y esta materia es de ${semMateria}° semestre`,
            );
          }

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
                          OR c.parcial_5 IS NOT NULL OR c.final IS NOT NULL, FALSE) AS con_notas
               FROM inscripciones_grupos i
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