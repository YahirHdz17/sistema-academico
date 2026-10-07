import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { DOMINIO_CORREO, normalizarNombre } from '../../common/utils/correo';
import { buildSet, Where } from '../../common/utils/sql';
import { paginar } from '../../common/dto/pagination.dto';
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
  constructor(private readonly db: DatabaseService) {}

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
  /** nombre@dominio; si ya existe, nombre2@dominio, nombre3@dominio... */
  private async generarCorreo(c: PoolClient, nombre: string, rol: string): Promise<string> {
    const base = normalizarNombre(nombre);
    if (!base) {
      throw new BadRequestException('El nombre debe contener letras o números para generar el correo');
    }
    const dominio = DOMINIO_CORREO[rol];

    // Evita que dos altas simultáneas generen el mismo correo
    await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`correo:${base}@${dominio}`]);

    const patron = `^${base}[0-9]*@${dominio.toLowerCase().replace(/\./g, '\\.')}$`;
    const { rows } = await c.query<{ email: string }>(
      `SELECT LOWER(email) AS email FROM usuarios WHERE LOWER(email) ~ $1`,
      [patron],
    );
    const usados = new Set(rows.map((r) => r.email));

    let candidato = `${base}@${dominio}`;
    let n = 1;
    while (usados.has(candidato.toLowerCase())) {
      n += 1;
      candidato = `${base}${n}@${dominio}`;
    }
    return candidato;
  }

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

    const hash = await bcrypt.hash(dto.password, 12);

    return this.db
      .transaction(
        async (c) => {
          const email = await this.generarCorreo(c, dto.nombre, dto.rol);

          const { rows } = await c.query(
            `INSERT INTO usuarios (email, password_hash, nombre, apellido_paterno, apellido_materno, telefono)
             VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
            [email, hash, dto.nombre.trim(), dto.apellidoPaterno.trim(),
             dto.apellidoMaterno?.trim() || null, dto.telefono],
          );
          const id = rows[0].id as string;

          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = $2`,
            [id, dto.rol],
          );

          const resultado: Record<string, unknown> = { id, email };

          if (dto.estudiante) {
            await this.validarCatalogo(c, 'carreras', dto.estudiante.carrera);
            const r = await c.query(
              `INSERT INTO estudiantes (usuario_id, carrera, semestre)
               VALUES ($1,$2,$3) RETURNING matricula`,
              [id, dto.estudiante.carrera, dto.estudiante.semestre ?? 1],
            );
            resultado.matricula = r.rows[0].matricula;
          }

          if (dto.profesor) {
            await this.validarCatalogo(c, 'departamentos', dto.profesor.departamento);
            const r = await c.query(
              `INSERT INTO profesores (usuario_id, departamento, especialidad)
               VALUES ($1,$2,$3) RETURNING numero_empleado`,
              [id, dto.profesor.departamento, dto.profesor.especialidad?.trim() || null],
            );
            resultado.numeroEmpleado = r.rows[0].numero_empleado;
          }

          if (dto.jefe) {
            await this.validarCatalogo(c, 'carreras', dto.jefe.carrera);
            const ocupada = await c.query(`SELECT 1 FROM jefes_carrera WHERE carrera = $1`, [dto.jefe.carrera]);
            if (ocupada.rowCount) {
              throw new ConflictException('Esa carrera ya tiene un jefe de carrera asignado');
            }
            await c.query(`INSERT INTO jefes_carrera (usuario_id, carrera) VALUES ($1,$2)`, [id, dto.jefe.carrera]);
            resultado.carrera = dto.jefe.carrera;
          }

          return resultado;
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505' && String(e.constraint ?? '').startsWith('jefes_carrera')) {
          throw new ConflictException('Esa carrera ya tiene un jefe de carrera asignado');
        }
        return mapDbError(e);
      });
  }

  // --------------------------------------------------------- actualizar
  async actualizar(id: string, dto: UpdateUsuarioDto, user: AuthUser, ip?: string) {
    if (id === user.userId && dto.activo === false) {
      throw new BadRequestException('No puedes desactivarte a ti mismo');
    }

    const { sets, params } = buildSet(dto, MAP_UPDATE);
    let revocarSesion = dto.activo === false;

    if (dto.password) {
      params.push(await bcrypt.hash(dto.password, 12));
      sets.push(`password_hash = $${params.length}`);
      revocarSesion = true;
    }
    if (revocarSesion) sets.push('refresh_token_hash = NULL');
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');

    params.push(id);
    return this.db
      .transaction(
        async (c) => {
          const res = await c.query(
            `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${params.length}
         RETURNING id, email, nombre, apellido_paterno, apellido_materno, telefono, activo`,
            params,
          );
          if (!res.rows[0]) throw new NotFoundException('Usuario no encontrado');
          return res.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  // ------------------------------------------- jefe de carrera -> profesor
  async convertirJefeEnProfesor(id: string, dto: ConvertirProfesorDto, user: AuthUser, ip?: string) {
    return this.db
      .transaction(
        async (c) => {
          const jefe = await c.query(
            `SELECT j.carrera, u.nombre
               FROM jefes_carrera j JOIN usuarios u ON u.id = j.usuario_id
              WHERE j.usuario_id = $1 FOR UPDATE OF j`,
            [id],
          );
          if (!jefe.rows[0]) {
            throw new BadRequestException('Solo un jefe de carrera puede convertirse en profesor');
          }
          await this.validarCatalogo(c, 'departamentos', dto.departamento);

          // 1) Libera la carrera
          await c.query(`DELETE FROM jefes_carrera WHERE usuario_id = $1`, [id]);

          // 2) Cambia el rol (un solo rol por usuario)
          await c.query(`DELETE FROM roles_usuarios WHERE usuario_id = $1`, [id]);
          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = 'PROFESOR'`,
            [id],
          );

          // 3) Perfil de profesor (número de empleado automático)
          const p = await c.query(
            `INSERT INTO profesores (usuario_id, departamento, especialidad)
             VALUES ($1,$2,$3) RETURNING numero_empleado`,
            [id, dto.departamento, dto.especialidad.trim()],
          );

          // 4) Correo con el dominio de profesor y sesión cerrada
          const email = await this.generarCorreo(c, jefe.rows[0].nombre, 'PROFESOR');
          await c.query(
            `UPDATE usuarios SET email = $2, refresh_token_hash = NULL WHERE id = $1`,
            [id, email],
          );

          return {
            message: 'El jefe de carrera ahora es profesor',
            email,
            numeroEmpleado: p.rows[0].numero_empleado,
            carreraLiberada: jefe.rows[0].carrera,
          };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}