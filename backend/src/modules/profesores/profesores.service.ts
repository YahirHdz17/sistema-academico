import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet } from '../../common/utils/sql';
import { CreateProfesorDto, UpdateProfesorDto } from './dto/profesores.dto';

@Injectable()
export class ProfesoresService {
  constructor(
    private readonly db: DatabaseService,
    private readonly usuarios: UsuariosService,
  ) {}

  async listar() {
    const { rows } = await this.db.query(
      `SELECT p.id, p.usuario_id, p.numero_empleado, p.departamento, p.especialidad,
              p.activo, p.fecha_alta, p.fecha_baja,
              u.email, u.nombre, u.apellido_paterno, u.apellido_materno,
              (SELECT COUNT(*)::int FROM grupos g WHERE g.profesor_id = p.id AND g.activo) AS grupos_activos
         FROM profesores p JOIN usuarios u ON u.id = p.usuario_id
     ORDER BY p.activo DESC, u.apellido_paterno, u.nombre`,
    );
    return rows;
  }

  /** Alta: crea usuario + rol PROFESOR + perfil en una sola transacción */
    /** Alta: correo y número de empleado se generan automáticamente */
   /** Alta: correo Gmail propio; la contraseña temporal se envía por correo */
  alta(dto: CreateProfesorDto, user: AuthUser, ip?: string) {
    return this.usuarios.crear(
      {
        email: dto.email,
        nombre: dto.nombre,
        apellidoPaterno: dto.apellidoPaterno,
        apellidoMaterno: dto.apellidoMaterno,
        telefono: dto.telefono,
        rol: 'PROFESOR',
        profesor: { departamento: dto.departamento, especialidad: dto.especialidad },
      },
      user,
      ip,
    );
  }

  async actualizar(id: number, dto: UpdateProfesorDto, user: AuthUser, ip?: string) {
    const { sets, params } = buildSet(dto, {
      departamento: 'departamento',
      especialidad: 'especialidad',
    });
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');
    params.push(id);

    return this.db
      .transaction(
        async (c) => {
          const res = await c.query(
            `UPDATE profesores SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params,
          );
          if (!res.rows[0]) throw new NotFoundException('Profesor no encontrado');
          return res.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  /** Baja: desactiva profesor y usuario, revoca sesión y deja sus grupos sin profesor */
  baja(id: number, user: AuthUser, ip?: string) {
    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE profesores SET activo = FALSE, fecha_baja = CURRENT_DATE
              WHERE id = $1 AND activo RETURNING usuario_id`,
            [id],
          );
          if (!r.rows[0]) throw new NotFoundException('Profesor no encontrado o ya dado de baja');

          await c.query(
            `UPDATE usuarios SET activo = FALSE, refresh_token_hash = NULL WHERE id = $1`,
            [r.rows[0].usuario_id],
          );
          const g = await c.query(
            `UPDATE grupos SET profesor_id = NULL WHERE profesor_id = $1 AND activo`,
            [id],
          );
          return { message: 'Profesor dado de baja', gruposSinProfesor: g.rowCount };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  reactivar(id: number, user: AuthUser, ip?: string) {
    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE profesores SET activo = TRUE, fecha_baja = NULL
              WHERE id = $1 AND NOT activo RETURNING usuario_id`,
            [id],
          );
          if (!r.rows[0]) throw new NotFoundException('Profesor no encontrado o ya activo');
          await c.query(`UPDATE usuarios SET activo = TRUE WHERE id = $1`, [r.rows[0].usuario_id]);
          return { message: 'Profesor reactivado' };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}