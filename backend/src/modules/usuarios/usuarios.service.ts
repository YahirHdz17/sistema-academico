import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet, Where } from '../../common/utils/sql';
import { paginar } from '../../common/dto/pagination.dto';
import { MailService } from '../auth/mail.service';
import { AuditService, normalizarIp } from '../audit/audit.service';
import {
  ConvertirProfesorDto, CreateUsuarioDto, ListUsuariosQuery, UpdateUsuarioDto,
} from './dto/usuarios.dto';

const MAP_UPDATE = {
  nombre: 'nombre',
  apellidoPaterno: 'apellido_paterno',
  apellidoMaterno: 'apellido_materno',
  telefono: 'telefono',
  activo: 'activo',
};

@Injectable()
export class UsuariosService {
  constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  async listar(q: ListUsuariosQuery) {
    const w = new Where();
    if (q.search) {
      w.add(`(u.email ILIKE ? OR (u.nombre || ' ' || u.apellido_paterno) ILIKE ?)`, `%${q.search}%`);
    }
    if (q.rol) {
      w.add(
        `EXISTS (SELECT 1 FROM roles_usuarios x JOIN roles y ON y.id = x.rol_id
                  WHERE x.usuario_id = u.id AND y.codigo = ?)`,
        q.rol,
      );
    }
    const { page, limit, offset } = paginar(q);

    const total = (
      await this.db.query(`SELECT COUNT(*)::int AS n FROM usuarios u ${w.sql}`, w.params)
    ).rows[0].n;

    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.telefono,
              u.activo, u.ultimo_login, u.created_at,
              COALESCE(array_agg(r.codigo ORDER BY r.codigo) FILTER (WHERE r.codigo IS NOT NULL), '{}') AS roles,
              (SELECT j.carrera FROM jefes_carrera j WHERE j.usuario_id = u.id) AS carrera_jefe
         FROM usuarios u
    LEFT JOIN roles_usuarios ru ON ru.usuario_id = u.id
    LEFT JOIN roles r           ON r.id = ru.rol_id
         ${w.sql}
     GROUP BY u.id
     ORDER BY u.created_at DESC
        LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
      [...w.params, limit, offset],
    );
    return { data: rows, total, page, limit };
  }

  async obtener(id: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.telefono,
              u.activo, u.ultimo_login, u.created_at,
              COALESCE((SELECT array_agg(r.codigo ORDER BY r.codigo)
                          FROM roles_usuarios ru JOIN roles r ON r.id = ru.rol_id
                         WHERE ru.usuario_id = u.id), '{}') AS roles,
              (SELECT row_to_json(e) FROM estudiantes e WHERE e.usuario_id = u.id) AS estudiante,
              (SELECT row_to_json(p) FROM profesores p  WHERE p.usuario_id = u.id) AS profesor,
              (SELECT j.carrera FROM jefes_carrera j    WHERE j.usuario_id = u.id) AS carrera_jefe
         FROM usuarios u WHERE u.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Usuario no encontrado');
    return rows[0];
  }

  // ------------------------------------------------------------ helpers
  private async validarCatalogo(c: PoolClient, tabla: 'carreras' | 'departamentos', valor: string) {
    const { rows } = await c.query(`SELECT 1 FROM ${tabla} WHERE nombre = $1`, [valor]);
    if (!rows.length) {
      throw new BadRequestException(
        tabla === 'carreras' ? 'La carrera no existe en el catálogo' : 'El departamento no existe en el catálogo',
      );
    }
  }

  // -------------------------------------------------------------- crear
  async crear(dto: CreateUsuarioDto, user: AuthUser, ip?: string) {
    const perfiles: Record<string, unknown> = {
      ESTUDIANTE: dto.estudiante,
      PROFESOR: dto.profesor,
      JEFE_CARRERA: dto.jefe,
    };
    for (const [rol, perfil] of Object.entries(perfiles)) {
      if (dto.rol === rol && !perfil) {
        throw new BadRequestException(`El rol ${rol} requiere sus datos de perfil`);
      }
      if (dto.rol !== rol && perfil) {
        throw new BadRequestException(`Los datos de perfil no corresponden al rol ${dto.rol}`);
      }
    }

    // Contraseña temporal: solo existe en memoria y en el correo
    const temporal = randomBytes(9).toString('base64url');
    const hash = await bcrypt.hash(temporal, 12);

    const resultado = await this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO usuarios
               (email, password_hash, nombre, apellido_paterno, apellido_materno, telefono, debe_cambiar_password)
             VALUES ($1,$2,$3,$4,$5,$6,TRUE) RETURNING id`,
            [dto.email, hash, dto.nombre.trim(), dto.apellidoPaterno.trim(),
             dto.apellidoMaterno?.trim() || null, dto.telefono],
          );
          const id = rows[0].id as string;

          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = $2`,
            [id, dto.rol],
          );

          const res: Record<string, unknown> = { id, email: dto.email };

          if (dto.estudiante) {
            await this.validarCatalogo(c, 'carreras', dto.estudiante.carrera);
            const r = await c.query(
              `INSERT INTO estudiantes (usuario_id, carrera, semestre)
               VALUES ($1,$2,$3) RETURNING matricula`,
              [id, dto.estudiante.carrera, dto.estudiante.semestre ?? 1],
            );
            res.matricula = r.rows[0].matricula;
          }

          if (dto.profesor) {
            await this.validarCatalogo(c, 'departamentos', dto.profesor.departamento);
            const r = await c.query(
              `INSERT INTO profesores (usuario_id, departamento, especialidad)
               VALUES ($1,$2,$3) RETURNING numero_empleado`,
              [id, dto.profesor.departamento, dto.profesor.especialidad?.trim() || null],
            );
            res.numeroEmpleado = r.rows[0].numero_empleado;
          }

          if (dto.jefe) {
            await this.validarCatalogo(c, 'carreras', dto.jefe.carrera);
            const ocupada = await c.query(`SELECT 1 FROM jefes_carrera WHERE carrera = $1`, [dto.jefe.carrera]);
            if (ocupada.rowCount) {
              throw new ConflictException('Esa carrera ya tiene un jefe de carrera asignado');
            }
            await c.query(`INSERT INTO jefes_carrera (usuario_id, carrera) VALUES ($1,$2)`, [id, dto.jefe.carrera]);
            res.carrera = dto.jefe.carrera;
          }

          // Si el correo no sale, se deshace todo: no quedan usuarios sin acceso
          try {
            await this.mail.enviarCredenciales(dto.email, dto.nombre.trim(), temporal, 'alta');
          } catch {
            throw new ServiceUnavailableException(
              'No se pudo enviar el correo con la contraseña temporal. El usuario NO fue creado.',
            );
          }
          return res;
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505' && String(e.constraint ?? '').startsWith('jefes_carrera')) {
          throw new ConflictException('Esa carrera ya tiene un jefe de carrera asignado');
        }
        if (e?.code === '23505' && String(e.constraint ?? '').includes('email')) {
          throw new ConflictException('Ese correo ya está registrado');
        }
        return mapDbError(e);
      });

    await this.audit.registrar(
      'USUARIO_CREADO',
      { usuarioId: resultado.id, rol: dto.rol },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'usuarios' },
    );
    return resultado;
  }

  // --------------------------------------------------------- actualizar
  async actualizar(id: string, dto: UpdateUsuarioDto, user: AuthUser, ip?: string) {
    if (id === user.userId && dto.activo === false) {
      throw new BadRequestException('No puedes desactivarte a ti mismo');
    }

    const { sets, params } = buildSet(dto, MAP_UPDATE);
    if (dto.activo === false) sets.push('refresh_token_hash = NULL');
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');

    params.push(id);
    const res = await this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${params.length}
         RETURNING id, email, nombre, apellido_paterno, apellido_materno, telefono, activo`,
            params,
          );
          if (!r.rows[0]) throw new NotFoundException('Usuario no encontrado');
          return r.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      dto.activo === false ? 'USUARIO_DESACTIVADO' : 'USUARIO_ACTUALIZADO',
      { usuarioId: id },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'usuarios' },
    );
    return res;
  }

  // ------------------------------------------- jefe de carrera -> profesor
  async convertirJefeEnProfesor(id: string, dto: ConvertirProfesorDto, user: AuthUser, ip?: string) {
    return this.db
      .transaction(
        async (c) => {
          const jefe = await c.query(
            `SELECT j.carrera, u.email
               FROM jefes_carrera j JOIN usuarios u ON u.id = j.usuario_id
              WHERE j.usuario_id = $1 FOR UPDATE OF j`,
            [id],
          );
          if (!jefe.rows[0]) {
            throw new BadRequestException('Solo un jefe de carrera puede convertirse en profesor');
          }
          await this.validarCatalogo(c, 'departamentos', dto.departamento);

          await c.query(`DELETE FROM jefes_carrera WHERE usuario_id = $1`, [id]);
          await c.query(`DELETE FROM roles_usuarios WHERE usuario_id = $1`, [id]);
          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = 'PROFESOR'`,
            [id],
          );

          const p = await c.query(
            `INSERT INTO profesores (usuario_id, departamento, especialidad)
             VALUES ($1,$2,$3) RETURNING numero_empleado`,
            [id, dto.departamento, dto.especialidad.trim()],
          );

          // El correo se conserva; solo se cierra la sesión para renovar el rol
          await c.query(`UPDATE usuarios SET refresh_token_hash = NULL WHERE id = $1`, [id]);

          return {
            message: 'El jefe de carrera ahora es profesor',
            email: jefe.rows[0].email as string,
            numeroEmpleado: p.rows[0].numero_empleado,
            carreraLiberada: jefe.rows[0].carrera,
          };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}