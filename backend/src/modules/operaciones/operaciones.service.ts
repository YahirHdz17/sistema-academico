import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import {
  CerrarPeriodoDto, LimpiarCalificacionDto, ReiniciarPasswordDto,
} from './dto/operaciones.dto';

@Injectable()
export class OperacionesService {
  constructor(private readonly db: DatabaseService) {}

  private async confirmar(user: AuthUser, password: string) {
    const { rows } = await this.db.query(
      `SELECT password_hash FROM usuarios WHERE id = $1 AND activo`,
      [user.userId],
    );
    if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) {
      throw new ForbiddenException('Confirmación de contraseña incorrecta');
    }
  }

  /** Deja constancia explícita (con motivo) además de lo que registren los triggers */
  private registrar(c: PoolClient, operacion: string, detalle: object, user: AuthUser, ip?: string) {
    return c.query(
      `INSERT INTO audit_logs (tabla, registro_id, accion, new_data, usuario_id, ip_origen)
       VALUES ('operaciones', $1, 'INSERT', $2::jsonb, $3, NULLIF($4::text, '')::inet)`,
      [operacion, JSON.stringify({ operacion, ...detalle }), user.userId, ip ?? ''],
    );
  }

  async cerrarPeriodo(dto: CerrarPeriodoDto, user: AuthUser, ip?: string) {
    await this.confirmar(user, dto.passwordConfirmacion);
    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE grupos SET activo = FALSE WHERE periodo = $1 AND activo RETURNING id`,
            [dto.periodo],
          );
          if (!r.rowCount) throw new BadRequestException('No hay grupos activos en ese periodo');
          await this.registrar(c, 'CERRAR_PERIODO',
            { periodo: dto.periodo, grupos: r.rowCount, motivo: dto.motivo }, user, ip);
          return { periodo: dto.periodo, gruposCerrados: r.rowCount };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  /** Borra todas las notas de una calificación (queda el UPDATE auditado con old_data) */
  async limpiarCalificacion(dto: LimpiarCalificacionDto, user: AuthUser, ip?: string) {
    await this.confirmar(user, dto.passwordConfirmacion);
    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE calificaciones
                                SET parcial_1 = NULL, parcial_2 = NULL, parcial_3 = NULL,
                    parcial_4 = NULL, parcial_5 = NULL, final = NULL,
                    observaciones = $2, registrado_por = $3
              WHERE id = $1 RETURNING id`,
            [dto.calificacionId, `Limpiada por administrador: ${dto.motivo}`, user.userId],
          );
          if (!r.rows[0]) throw new NotFoundException('Calificación no encontrada');
          await this.registrar(c, 'LIMPIAR_CALIFICACION',
            { calificacionId: dto.calificacionId, motivo: dto.motivo }, user, ip);
          return { message: 'Calificación limpiada', id: r.rows[0].id };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }

  async reiniciarPassword(dto: ReiniciarPasswordDto, user: AuthUser, ip?: string) {
    await this.confirmar(user, dto.passwordConfirmacion);
    const hash = await bcrypt.hash(dto.nuevaPassword, 12);
    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE usuarios SET password_hash = $2, refresh_token_hash = NULL
              WHERE id = $1 RETURNING id, email`,
            [dto.usuarioId, hash],
          );
          if (!r.rows[0]) throw new NotFoundException('Usuario no encontrado');
          await this.registrar(c, 'REINICIAR_PASSWORD',
            { usuarioId: dto.usuarioId, motivo: dto.motivo }, user, ip);
          return { message: 'Contraseña reiniciada y sesiones revocadas', email: r.rows[0].email };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);
  }
}