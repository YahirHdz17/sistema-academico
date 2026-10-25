import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { Where } from '../../common/utils/sql';
import { CreateSolicitudDto, ListSolicitudesQuery, ResolverSolicitudDto } from './dto/solicitudes.dto';
import { generarConstanciaPdf } from './constancia/constancia.pdf';

/** Tipos que exigen elegir una materia (la revisión se maneja aparte, con el profesor) */
const REQUIEREN_GRUPO = ['BAJA_MATERIA'];

const ETIQUETA: Record<string, string> = {
  CONSTANCIA: 'Constancia',
  REVISION_CALIFICACION: 'Revisión de calificación',
  BAJA_TEMPORAL: 'Baja temporal',
  BAJA_MATERIA: 'Baja de materia',
  OTRA: 'Otra',
};

@Injectable()
export class SolicitudesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
    private readonly notif: NotificacionesService,
  ) {}

  // ============================================================ crear
  async crear(dto: CreateSolicitudDto, user: AuthUser, ip?: string) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    if (dto.tipo === 'CONSTANCIA') return this.crearConstancia(estudianteId, user, ip);
    if (dto.tipo === 'REVISION_CALIFICACION') return this.crearRevision(estudianteId, dto, user, ip);
    return this.crearParaJefe(estudianteId, dto, user, ip);
  }

  // ------------------------------------------------ constancia: automática
  private async crearConstancia(estudianteId: number, user: AuthUser, ip?: string) {
    const { rows } = await this.db.query(
      `SELECT u.nombre, u.apellido_paterno, u.apellido_materno,
              e.matricula, e.semestre, e.carrera, e.estatus,
              (SELECT g.periodo
                 FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
                WHERE i.estudiante_id = e.id
             ORDER BY g.activo DESC, i.fecha_inscripcion DESC LIMIT 1) AS periodo
         FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id
        WHERE e.id = $1`,
      [estudianteId],
    );
    const e = rows[0];
    if (e.estatus !== 'ACTIVO') {
      throw new BadRequestException('Solo los estudiantes con estatus activo pueden solicitar la constancia');
    }
    if (!e.periodo) {
      throw new BadRequestException('Aún no estás inscrito en ningún grupo, por lo que no hay periodo que constatar');
    }

    const fecha = new Date();
    const folio =
      `${fecha.getFullYear()}${String(fecha.getMonth() + 1).padStart(2, '0')}${String(fecha.getDate()).padStart(2, '0')}` +
      String(randomInt(100_000_000, 1_000_000_000));
    const base = process.env.PUBLIC_API_URL ?? 'http://localhost:3000';

    const pdf = await generarConstanciaPdf({
      nombreCompleto: [e.apellido_paterno, e.apellido_materno, e.nombre].filter(Boolean).join(' ').toUpperCase(),
      matricula: e.matricula,
      semestre: e.semestre,
      carrera: e.carrera,
      periodo: e.periodo,
      folio,
      fecha,
      urlVerificacion: `${base}/api/constancias/verificar/${folio}`,
    });
    const nombreArchivo = `Constancia_${e.matricula}.pdf`;

    return this.db
      .transaction(
        async (c) => {
          const s = await c.query(
            `INSERT INTO solicitudes (estudiante_id, tipo, asunto, estatus, respuesta, resuelto_en)
             VALUES ($1, 'CONSTANCIA', 'Constancia de estudios', 'APROBADA', $2, NOW()) RETURNING *`,
            [estudianteId, `Constancia generada automáticamente. Folio ${folio}`],
          );
          const d = await c.query(
            `INSERT INTO documentos
               (estudiante_id, tipo, nombre_original, ruta_archivo, mime_type, tamano_bytes,
                estatus, origen, solicitud_id, contenido, folio)
             VALUES ($1, 'CONSTANCIA', $2, NULL, 'application/pdf', $3, 'APROBADO', 'SISTEMA', $4, $5, $6)
             RETURNING id`,
            [estudianteId, nombreArchivo, pdf.length, s.rows[0].id, pdf, folio],
          );
          await this.notif.crear(
            c, user.userId, 'Tu constancia está lista',
            `Folio ${folio}. Puedes descargarla en Mis Solicitudes.`, '/estudiante/solicitudes',
          );
          return { ...s.rows[0], documento_id: d.rows[0].id, nombre_archivo: nombreArchivo };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  // ------------------------- revisión de calificación: va al profesor del grupo
  private async crearRevision(estudianteId: number, dto: CreateSolicitudDto, user: AuthUser, ip?: string) {
    if (!dto.grupoId) throw new BadRequestException('Selecciona la materia que quieres revisar');

    const g = (
      await this.db.query(
        `SELECT g.clave, g.materia, p.usuario_id AS profesor_usuario, p.activo AS profesor_activo,
                e.matricula, u.nombre, u.apellido_paterno
           FROM inscripciones_grupos i
           JOIN grupos g       ON g.id = i.grupo_id
           JOIN estudiantes e  ON e.id = i.estudiante_id
           JOIN usuarios u     ON u.id = e.usuario_id
      LEFT JOIN profesores p   ON p.id = g.profesor_id
          WHERE i.estudiante_id = $1 AND i.grupo_id = $2`,
        [estudianteId, dto.grupoId],
      )
    ).rows[0];
    if (!g) throw new BadRequestException('No estás inscrito en ese grupo');
    if (!g.profesor_usuario || !g.profesor_activo) {
      throw new ConflictException('Esa materia no tiene un profesor asignado. Contacta a tu jefe de carrera.');
    }

    const dup = await this.db.query(
      `SELECT 1 FROM solicitudes
        WHERE estudiante_id = $1 AND tipo = 'REVISION_CALIFICACION' AND grupo_id = $2
          AND estatus IN ('PENDIENTE','EN_REVISION')`,
      [estudianteId, dto.grupoId],
    );
    if (dup.rowCount) throw new ConflictException('Ya tienes una revisión pendiente para esa materia');

    const asunto = `Revisión de calificación: ${g.materia}`;
    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO solicitudes (estudiante_id, tipo, asunto, descripcion, grupo_id)
             VALUES ($1, 'REVISION_CALIFICACION', $2, $3, $4) RETURNING *`,
            [estudianteId, asunto, dto.descripcion?.trim() || null, dto.grupoId],
          );
          await this.notif.crear(
            c, g.profesor_usuario, 'Nueva revisión de calificación',
            `${g.nombre} ${g.apellido_paterno} (${g.matricula}) · ${g.clave} ${g.materia}`,
            '/profesor/solicitudes',
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  // ------------------------------- resto de tipos: llegan al jefe de su carrera
  private async crearParaJefe(estudianteId: number, dto: CreateSolicitudDto, user: AuthUser, ip?: string) {
    const info = (
      await this.db.query(
        `SELECT e.carrera, e.matricula, u.nombre, u.apellido_paterno,
                (SELECT j.usuario_id FROM jefes_carrera j WHERE j.carrera = e.carrera) AS jefe_id
           FROM estudiantes e JOIN usuarios u ON u.id = e.usuario_id WHERE e.id = $1`,
        [estudianteId],
      )
    ).rows[0];
    if (!info.jefe_id) {
      throw new ConflictException('Tu carrera aún no tiene un jefe de carrera asignado. Contacta al administrador.');
    }

    let grupo: { clave: string; materia: string } | null = null;
    if (REQUIEREN_GRUPO.includes(dto.tipo)) {
      if (!dto.grupoId) throw new BadRequestException('Selecciona la materia de tu solicitud');
      const g = (
        await this.db.query(
          `SELECT g.clave, g.materia, g.activo
             FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
            WHERE i.estudiante_id = $1 AND i.grupo_id = $2`,
          [estudianteId, dto.grupoId],
        )
      ).rows[0];
      if (!g) throw new BadRequestException('No estás inscrito en ese grupo');
      if (dto.tipo === 'BAJA_MATERIA' && !g.activo) throw new BadRequestException('Ese grupo ya está cerrado');

      const dup = await this.db.query(
        `SELECT 1 FROM solicitudes
          WHERE estudiante_id = $1 AND tipo = $2::tipo_solicitud AND grupo_id = $3
            AND estatus IN ('PENDIENTE','EN_REVISION')`,
        [estudianteId, dto.tipo, dto.grupoId],
      );
      if (dup.rowCount) throw new ConflictException('Ya tienes una solicitud pendiente de este tipo para esa materia');
      grupo = { clave: g.clave, materia: g.materia };
    }

    let asunto = dto.asunto?.trim();
    if (dto.tipo === 'OTRA' && !asunto) throw new BadRequestException('Indica el asunto de tu solicitud');
    asunto ??= grupo ? `${ETIQUETA[dto.tipo]}: ${grupo.materia}` : ETIQUETA[dto.tipo];

    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO solicitudes (estudiante_id, tipo, asunto, descripcion, grupo_id)
             VALUES ($1, $2::tipo_solicitud, $3, $4, $5) RETURNING *`,
            [estudianteId, dto.tipo, asunto, dto.descripcion?.trim() || null, grupo ? dto.grupoId : null],
          );
          await this.notif.crear(
            c, info.jefe_id, `Nueva solicitud: ${ETIQUETA[dto.tipo]}`,
            `${info.nombre} ${info.apellido_paterno} (${info.matricula}). ${asunto}`,
            '/jefe-carrera/solicitudes',
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  // ============================================================ alumno
  async mias(user: AuthUser) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    const { rows } = await this.db.query(
      `SELECT s.id, s.tipo, s.asunto, s.descripcion, s.estatus, s.respuesta, s.resuelto_en, s.created_at,
              s.grupo_id, g.clave AS grupo_clave, g.materia AS grupo_materia,
              (SELECT d.id FROM documentos d WHERE d.solicitud_id = s.id ORDER BY d.id DESC LIMIT 1) AS documento_id
         FROM solicitudes s LEFT JOIN grupos g ON g.id = s.grupo_id
        WHERE s.estudiante_id = $1 ORDER BY s.created_at DESC`,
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
          if (!rows[0]) throw new NotFoundException('La solicitud no existe o ya no se puede cancelar');
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  // ======================================================= jefe de carrera
  /** Bandeja: el jefe solo ve las de su carrera; el admin ve todas.
   *  Quedan fuera las constancias (automáticas) y las revisiones (las atiende el profesor). */
  async listar(q: ListSolicitudesQuery, user: AuthUser) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const w = new Where();
    w.add(`s.tipo <> ?::tipo_solicitud`, 'CONSTANCIA');
    w.add(`s.tipo <> ?::tipo_solicitud`, 'REVISION_CALIFICACION');
    if (alcance) w.add('e.carrera = ?', alcance);
    if (q.estatus) w.add('s.estatus = ?::estatus_solicitud', q.estatus);
    if (q.tipo) w.add('s.tipo = ?::tipo_solicitud', q.tipo);

    const { rows } = await this.db.query(
      `SELECT s.id, s.tipo, s.asunto, s.descripcion, s.estatus, s.respuesta, s.resuelto_en, s.created_at,
              s.grupo_id, g.clave AS grupo_clave, g.materia AS grupo_materia,
              e.id AS estudiante_id, e.matricula, e.carrera,
              (u.nombre || ' ' || u.apellido_paterno || COALESCE(' ' || u.apellido_materno, '')) AS estudiante
         FROM solicitudes s
         JOIN estudiantes e ON e.id = s.estudiante_id
         JOIN usuarios u    ON u.id = e.usuario_id
    LEFT JOIN grupos g      ON g.id = s.grupo_id
         ${w.sql}
     ORDER BY (s.estatus = 'PENDIENTE') DESC, s.created_at DESC
        LIMIT 300`,
      w.params,
    );
    return rows;
  }

  async resolver(id: number, dto: ResolverSolicitudDto, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user);

    return this.db
      .transaction(
        async (c) => {
          const s = (
            await c.query(
              `SELECT s.tipo, s.estatus, s.grupo_id, s.estudiante_id, s.asunto,
                      e.carrera, e.usuario_id AS estudiante_usuario
                 FROM solicitudes s JOIN estudiantes e ON e.id = s.estudiante_id
                WHERE s.id = $1 FOR UPDATE OF s`,
              [id],
            )
          ).rows[0];
          if (!s) throw new NotFoundException('Solicitud no encontrada');
          if (alcance && s.carrera !== alcance) {
            throw new ForbiddenException('Esta solicitud pertenece a otra carrera');
          }
          if (s.tipo === 'CONSTANCIA') throw new BadRequestException('Las constancias son automáticas');
          if (s.tipo === 'REVISION_CALIFICACION') {
            throw new BadRequestException('Las revisiones de calificación las atiende el profesor del grupo');
          }
          if (!['PENDIENTE', 'EN_REVISION'].includes(s.estatus)) {
            throw new ConflictException('La solicitud ya fue resuelta o cancelada');
          }

          const upd = await c.query(
            `UPDATE solicitudes
                SET estatus = $1::estatus_solicitud, respuesta = $2, resuelto_por = $3, resuelto_en = NOW()
              WHERE id = $4
          RETURNING id, estatus, respuesta, resuelto_en`,
            [dto.estatus, dto.respuesta?.trim() || null, user.userId, id],
          );

          // Baja de materia aceptada: el alumno sale del grupo al instante
          let alumnoRetirado = false;
          if (dto.estatus === 'APROBADA' && s.tipo === 'BAJA_MATERIA' && s.grupo_id) {
            const del = await c.query(
              `DELETE FROM inscripciones_grupos WHERE grupo_id = $1 AND estudiante_id = $2`,
              [s.grupo_id, s.estudiante_id],
            );
            alumnoRetirado = (del.rowCount ?? 0) > 0;
          }

          const aceptada = dto.estatus === 'APROBADA';
          await this.notif.crear(
            c, s.estudiante_usuario,
            aceptada ? 'Tu solicitud fue aceptada' : 'Tu solicitud fue rechazada',
            `${s.asunto}${dto.respuesta?.trim() ? `. ${dto.respuesta.trim()}` : ''}`,
            '/estudiante/solicitudes',
          );
          return { ...upd.rows[0], alumnoRetirado };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  // ============================================================ profesor
  /** Bandeja del profesor: solo revisiones de SUS grupos, con la calificación actual */
  async listarRevisiones(q: ListSolicitudesQuery, user: AuthUser) {
    const profesorId = await this.perfiles.profesorId(user.userId);
    const w = new Where();
    w.add('g.profesor_id = ?', profesorId);
    w.add(`s.tipo = ?::tipo_solicitud`, 'REVISION_CALIFICACION');
    if (q.estatus) w.add('s.estatus = ?::estatus_solicitud', q.estatus);

    const { rows } = await this.db.query(
      `SELECT s.id, s.tipo, s.asunto, s.descripcion, s.estatus, s.respuesta, s.resuelto_en, s.created_at,
              g.id AS grupo_id, g.clave AS grupo_clave, g.materia AS grupo_materia, g.periodo,
              e.matricula,
              (u.nombre || ' ' || u.apellido_paterno || COALESCE(' ' || u.apellido_materno, '')) AS estudiante,
              c.parcial_1, c.parcial_2, c.parcial_3, c.final
         FROM solicitudes s
         JOIN grupos g       ON g.id = s.grupo_id
         JOIN estudiantes e  ON e.id = s.estudiante_id
         JOIN usuarios u     ON u.id = e.usuario_id
    LEFT JOIN inscripciones_grupos i ON i.grupo_id = s.grupo_id AND i.estudiante_id = s.estudiante_id
    LEFT JOIN calificaciones c       ON c.inscripcion_id = i.id
         ${w.sql}
     ORDER BY (s.estatus = 'PENDIENTE') DESC, s.created_at DESC
        LIMIT 300`,
      w.params,
    );
    return rows;
  }

  async resolverRevision(id: number, dto: ResolverSolicitudDto, user: AuthUser, ip?: string) {
    const profesorId = await this.perfiles.profesorId(user.userId);

    return this.db
      .transaction(
        async (c) => {
          const s = (
            await c.query(
              `SELECT s.tipo, s.estatus, s.asunto, g.profesor_id, e.usuario_id AS estudiante_usuario
                 FROM solicitudes s
                 JOIN estudiantes e ON e.id = s.estudiante_id
            LEFT JOIN grupos g      ON g.id = s.grupo_id
                WHERE s.id = $1 FOR UPDATE OF s`,
              [id],
            )
          ).rows[0];
          if (!s || s.tipo !== 'REVISION_CALIFICACION') throw new NotFoundException('Solicitud no encontrada');
          if (s.profesor_id !== profesorId) {
            throw new ForbiddenException('Esta revisión pertenece a otro profesor');
          }
          if (!['PENDIENTE', 'EN_REVISION'].includes(s.estatus)) {
            throw new ConflictException('La solicitud ya fue resuelta o cancelada');
          }

          const upd = await c.query(
            `UPDATE solicitudes
                SET estatus = $1::estatus_solicitud, respuesta = $2, resuelto_por = $3, resuelto_en = NOW()
              WHERE id = $4
          RETURNING id, estatus, respuesta, resuelto_en`,
            [dto.estatus, dto.respuesta?.trim() || null, user.userId, id],
          );

          const aceptada = dto.estatus === 'APROBADA';
          await this.notif.crear(
            c, s.estudiante_usuario,
            aceptada ? 'Tu revisión fue aceptada' : 'Tu revisión fue rechazada',
            `${s.asunto}${dto.respuesta?.trim() ? `. ${dto.respuesta.trim()}` : ''}`,
            '/estudiante/solicitudes',
          );
          return upd.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}