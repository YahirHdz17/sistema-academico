import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { MailService } from '../auth/mail.service';
import { AuditService, normalizarIp } from '../audit/audit.service';
import {
  CerrarPeriodoDto, LimpiarCalificacionDto, ReiniciarPasswordDto,
} from './dto/operaciones.dto';

@Injectable()
export class OperacionesService {
    constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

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

   /** Solo cuentas bloqueadas: genera una temporal, la envía por correo y limpia el bloqueo */
  async reiniciarPassword(dto: ReiniciarPasswordDto, user: AuthUser, ip?: string) {
    await this.confirmar(user, dto.passwordConfirmacion);
    const temporal = randomBytes(9).toString('base64url');
    const hash = await bcrypt.hash(temporal, 12);

    const res = await this.db
      .transaction(
        async (c) => {
          const u = await c.query(
            `SELECT id, email, nombre, (bloqueado_hasta IS NOT NULL AND bloqueado_hasta > NOW()) AS bloqueada
               FROM usuarios WHERE id = $1 FOR UPDATE`,
            [dto.usuarioId],
          );
          if (!u.rows[0]) throw new NotFoundException('Usuario no encontrado');
          if (!u.rows[0].bloqueada) {
            throw new BadRequestException('Solo se puede restablecer la contraseña de una cuenta bloqueada');
          }

          await c.query(
            `UPDATE usuarios
                SET password_hash = $2, refresh_token_hash = NULL, debe_cambiar_password = TRUE,
                    intentos_fallidos = 0, bloqueado_hasta = NULL
              WHERE id = $1`,
            [dto.usuarioId, hash],
          );

          try {
            await this.mail.enviarCredenciales(u.rows[0].email, u.rows[0].nombre, temporal, 'reinicio');
          } catch {
            throw new ServiceUnavailableException(
              'No se pudo enviar el correo con la contraseña temporal. No se hizo ningún cambio.',
            );
          }

          await this.registrar(c, 'REINICIAR_PASSWORD',
            { usuarioId: dto.usuarioId, motivo: dto.motivo }, user, ip);
          return { message: 'Cuenta desbloqueada. La contraseña temporal se envió por correo', email: u.rows[0].email };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      'CUENTA_DESBLOQUEADA',
      { usuarioId: dto.usuarioId, motivo: dto.motivo },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'operaciones' },
    );
    return res;
  }
    /** Cuentas con bloqueo vigente por intentos fallidos */
  async cuentasBloqueadas() {
    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.bloqueado_hasta,
              (SELECT string_agg(r.codigo, ', ') FROM roles_usuarios ru JOIN roles r ON r.id = ru.rol_id
                WHERE ru.usuario_id = u.id) AS roles
         FROM usuarios u
        WHERE u.bloqueado_hasta IS NOT NULL AND u.bloqueado_hasta > NOW()
     ORDER BY u.bloqueado_hasta DESC`,
    );
    return rows;
  }

  /** Quita el bloqueo sin cambiar la contraseña (el usuario ya la conoce) */
  async desbloquear(dto: ReiniciarPasswordDto, user: AuthUser, ip?: string) {
    await this.confirmar(user, dto.passwordConfirmacion);
    const res = await this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL
              WHERE id = $1 AND bloqueado_hasta IS NOT NULL AND bloqueado_hasta > NOW()
          RETURNING id, email`,
            [dto.usuarioId],
          );
          if (!r.rows[0]) throw new BadRequestException('La cuenta no está bloqueada');
          await this.registrar(c, 'DESBLOQUEAR_CUENTA', { usuarioId: dto.usuarioId, motivo: dto.motivo }, user, ip);
          return { message: 'Cuenta desbloqueada', email: r.rows[0].email as string };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      'CUENTA_DESBLOQUEADA',
      { usuarioId: dto.usuarioId, motivo: dto.motivo, restablecioPassword: false },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'operaciones' },
    );
    return res;
  }
}