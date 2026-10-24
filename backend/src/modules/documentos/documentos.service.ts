import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { closeSync, createReadStream, existsSync, openSync, readSync } from 'fs';
import { unlink } from 'fs/promises';
import { join, resolve } from 'path';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { Where } from '../../common/utils/sql';
import { Readable } from 'stream';
import { ListDocumentosQuery, RevisionDocumentoDto, SubirDocumentoDto } from './dto/documentos.dto';

@Injectable()
export class DocumentosService {
  private readonly dir: string;

  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
    config: ConfigService,
  ) {
    this.dir = resolve(config.get<string>('UPLOADS_DIR', './uploads'));
  }

  /** Verifica los "magic bytes": el contenido real debe coincidir con el mime declarado */
  private firmaValida(ruta: string, mime: string): boolean {
    const buf = Buffer.alloc(8);
    const fd = openSync(ruta, 'r');
    try {
      readSync(fd, buf, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (mime === 'application/pdf') return buf.subarray(0, 4).toString('latin1') === '%PDF';
    if (mime === 'image/png') return buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    return false;
  }

  async subir(file: Express.Multer.File | undefined, dto: SubirDocumentoDto, user: AuthUser, ip?: string) {
    if (!file) throw new BadRequestException('Archivo requerido (campo "archivo")');

    try {
      if (!this.firmaValida(file.path, file.mimetype)) {
        throw new BadRequestException('El contenido del archivo no coincide con su tipo');
      }
      const estudianteId = await this.perfiles.estudianteId(user.userId);
      // Multer entrega el nombre en latin1; lo convertimos a UTF-8
      const nombre = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 255);

      return await this.db.transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO documentos (estudiante_id, tipo, nombre_original, ruta_archivo, mime_type, tamano_bytes)
             VALUES ($1,$2,$3,$4,$5,$6)
          RETURNING id, tipo, nombre_original, mime_type, tamano_bytes, estatus, created_at`,
            [estudianteId, dto.tipo, nombre, file.filename, file.mimetype, file.size],
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      );
    } catch (e) {
      await unlink(file.path).catch(() => undefined); // no dejar archivos huérfanos
      return mapDbError(e);
    }
  }

  async mios(user: AuthUser) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    const { rows } = await this.db.query(
      `SELECT id, tipo, nombre_original, mime_type, tamano_bytes, estatus, comentarios, created_at
         FROM documentos WHERE estudiante_id = $1 ORDER BY created_at DESC`,
      [estudianteId],
    );
    return rows;
  }

  /** Bandeja de revisión (Jefe de carrera / Admin) */
  async listar(q: ListDocumentosQuery) {
    const w = new Where();
    if (q.estatus) w.add('d.estatus = ?::estatus_documento', q.estatus);
    if (q.estudianteId) w.add('d.estudiante_id = ?', q.estudianteId);
    const { rows } = await this.db.query(
      `SELECT d.id, d.tipo, d.nombre_original, d.estatus, d.comentarios, d.created_at,
              e.id AS estudiante_id, e.matricula, (u.nombre || ' ' || u.apellido_paterno) AS estudiante
         FROM documentos d
         JOIN estudiantes e ON e.id = d.estudiante_id
         JOIN usuarios u    ON u.id = e.usuario_id
         ${w.sql}
     ORDER BY d.created_at DESC LIMIT 200`,
      w.params,
    );
    return rows;
  }

    async archivo(id: number, user: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT d.nombre_original, d.mime_type, d.ruta_archivo, d.contenido, e.usuario_id
         FROM documentos d JOIN estudiantes e ON e.id = d.estudiante_id
        WHERE d.id = $1`,
      [id],
    );
    const doc = rows[0];
    if (!doc) throw new NotFoundException('Documento no encontrado');

    const esDueno = doc.usuario_id === user.userId;
    if (!esDueno && !user.permisos.includes('documentos:revisar')) {
      throw new ForbiddenException('No puedes acceder a este documento');
    }

    // Documentos del sistema (constancias): el PDF vive en la base de datos
    if (doc.contenido) return { doc, stream: Readable.from([doc.contenido as Buffer]) };

    const ruta = join(this.dir, doc.ruta_archivo);
    if (!existsSync(ruta)) throw new NotFoundException('Archivo no disponible');
    return { doc, stream: createReadStream(ruta) };
  }

  revisar(id: number, dto: RevisionDocumentoDto, user: AuthUser, ip?: string) {
    if (dto.estatus === 'RECHAZADO' && !dto.comentarios?.trim()) {
      throw new BadRequestException('Indica el motivo del rechazo en "comentarios"');
    }
    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `UPDATE documentos
                SET estatus = $1::estatus_documento, comentarios = $2, revisado_por = $3
              WHERE id = $4
          RETURNING id, estatus, comentarios`,
            [dto.estatus, dto.comentarios ?? null, user.userId, id],
          );
          if (!rows[0]) throw new NotFoundException('Documento no encontrado');
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  /** El estudiante solo puede borrar documentos que no estén aprobados */
  async eliminar(id: number, user: AuthUser, ip?: string) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    const ruta = await this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `SELECT ruta_archivo, estatus FROM documentos
              WHERE id = $1 AND estudiante_id = $2 FOR UPDATE`,
            [id, estudianteId],
          );
          if (!rows[0]) throw new NotFoundException('Documento no encontrado');
          if (rows[0].estatus === 'APROBADO') {
            throw new ConflictException('Un documento aprobado no se puede eliminar');
          }
          await c.query(`DELETE FROM documentos WHERE id = $1`, [id]);
          return rows[0].ruta_archivo as string | null;
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    if (ruta) await unlink(join(this.dir, ruta)).catch(() => undefined);
    return { message: 'Documento eliminado' };
  }
}