import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet, Where } from '../../common/utils/sql';
import { paginar } from '../../common/dto/pagination.dto';
import { CreateUsuarioDto, ListUsuariosQuery, UpdateUsuarioDto } from './dto/usuarios.dto';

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
              COALESCE(array_agg(r.codigo ORDER BY r.codigo) FILTER (WHERE r.codigo IS NOT NULL), '{}') AS roles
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
              (SELECT row_to_json(p) FROM profesores p  WHERE p.usuario_id = u.id) AS profesor
         FROM usuarios u WHERE u.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Usuario no encontrado');
    return rows[0];
  }

  async crear(dto: CreateUsuarioDto, user: AuthUser, ip?: string) {
    if (dto.roles.includes('ESTUDIANTE') && !dto.estudiante) {
      throw new BadRequestException('El rol ESTUDIANTE requiere el objeto "estudiante"');
    }
    if (dto.roles.includes('PROFESOR') && !dto.profesor) {
      throw new BadRequestException('El rol PROFESOR requiere el objeto "profesor"');
    }
    if (dto.estudiante && !dto.roles.includes('ESTUDIANTE')) {
      throw new BadRequestException('Perfil de estudiante sin el rol ESTUDIANTE');
    }
    if (dto.profesor && !dto.roles.includes('PROFESOR')) {
      throw new BadRequestException('Perfil de profesor sin el rol PROFESOR');
    }

    const hash = await bcrypt.hash(dto.password, 12);

    return this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO usuarios (email, password_hash, nombre, apellido_paterno, apellido_materno, telefono)
             VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, email`,
            [dto.email.trim(), hash, dto.nombre, dto.apellidoPaterno,
             dto.apellidoMaterno ?? null, dto.telefono ?? null],
          );
          const id = rows[0].id;

          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = ANY($2::text[])`,
            [id, dto.roles],
          );

          if (dto.estudiante) {
            await c.query(
              `INSERT INTO estudiantes (usuario_id, matricula, carrera, semestre)
               VALUES ($1,$2,$3,$4)`,
              [id, dto.estudiante.matricula, dto.estudiante.carrera, dto.estudiante.semestre ?? 1],
            );
          }
          if (dto.profesor) {
            await c.query(
              `INSERT INTO profesores (usuario_id, numero_empleado, departamento, especialidad)
               VALUES ($1,$2,$3,$4)`,
              [id, dto.profesor.numeroEmpleado, dto.profesor.departamento ?? null,
               dto.profesor.especialidad ?? null],
            );
          }
          return { id, email: rows[0].email };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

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

  async asignarRoles(id: string, roles: string[], user: AuthUser, ip?: string) {
    if (id === user.userId && !roles.includes('ADMIN')) {
      throw new BadRequestException('No puedes quitarte el rol ADMIN a ti mismo');
    }

    const { rows } = await this.db.query(
      `SELECT EXISTS(SELECT 1 FROM usuarios    WHERE id = $1)         AS existe,
              EXISTS(SELECT 1 FROM estudiantes WHERE usuario_id = $1) AS es_est,
              EXISTS(SELECT 1 FROM profesores  WHERE usuario_id = $1) AS es_prof`,
      [id],
    );
    if (!rows[0].existe) throw new NotFoundException('Usuario no encontrado');
    if (roles.includes('ESTUDIANTE') && !rows[0].es_est) {
      throw new BadRequestException('El usuario no tiene perfil de estudiante');
    }
    if (roles.includes('PROFESOR') && !rows[0].es_prof) {
      throw new BadRequestException('El usuario no tiene perfil de profesor');
    }

    await this.db
      .transaction(
        async (c) => {
          await c.query(
            `DELETE FROM roles_usuarios
              WHERE usuario_id = $1
                AND rol_id NOT IN (SELECT id FROM roles WHERE codigo = ANY($2::text[]))`,
            [id, roles],
          );
          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = ANY($2::text[])
             ON CONFLICT DO NOTHING`,
            [id, roles],
          );
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    return { id, roles, nota: 'Los roles nuevos se reflejan al renovar el accessToken' };
  }
}