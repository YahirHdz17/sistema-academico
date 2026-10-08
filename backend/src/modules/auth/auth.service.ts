
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { DatabaseService } from '../../database/database.service';
import { MailService } from './mail.service';
import {
  JwtPayload,
  RefreshPayload,
} from '../../common/interfaces/auth.interfaces';

// Hash falso para igualar tiempos de respuesta cuando el email no existe
const DUMMY_HASH = bcrypt.hashSync('contrasena-falsa-no-usar', 12);

interface UsuarioRow {
  id: string;
  email: string;
  password_hash: string;
  nombre: string;
  apellido_paterno: string;
  activo: boolean;
  refresh_token_hash: string | null;
}

interface PasswordResetRow {
  id: string;
  usuario_id: string;
  expires_at: Date;
  used_at: Date | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  // ------------------------------------------------------------ LOGIN
  async login(email: string, password: string) {
    const { rows } = await this.db.query<UsuarioRow>(
      `SELECT id, email, password_hash, nombre, apellido_paterno, activo, refresh_token_hash
         FROM usuarios WHERE LOWER(email) = LOWER($1)`,
      [email],
    );
    const user = rows[0];

    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok || !user.activo) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const roles = await this.obtenerRoles(user.id);
    const tokens = await this.emitirTokens(user.id, user.email, roles);

    await this.db.query(
      `UPDATE usuarios SET refresh_token_hash = $2, ultimo_login = NOW() WHERE id = $1`,
      [user.id, this.hash(tokens.refreshToken)],
    );

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        nombre: `${user.nombre} ${user.apellido_paterno}`,
        roles,
      },
    };
  }

  // ---------------------------------------------------------- REFRESH
  async refresh(refreshToken: string) {
    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }
    if (payload.type !== 'refresh') throw new UnauthorizedException();

    const { rows } = await this.db.query<UsuarioRow>(
      `SELECT id, email, activo, refresh_token_hash FROM usuarios WHERE id = $1`,
      [payload.user_id],
    );
    const user = rows[0];
    if (!user || !user.activo || !user.refresh_token_hash) {
      throw new UnauthorizedException('Sesión no válida');
    }

    const a = Buffer.from(this.hash(refreshToken));
    const b = Buffer.from(user.refresh_token_hash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      // Token reutilizado o ya rotado: invalidamos la sesión por seguridad
      await this.db.query(
        `UPDATE usuarios SET refresh_token_hash = NULL WHERE id = $1`,
        [user.id],
      );
      throw new UnauthorizedException('Refresh token revocado');
    }

    // Rotación: se emite un par nuevo y se invalida el anterior
    const roles = await this.obtenerRoles(user.id);
    const tokens = await this.emitirTokens(user.id, user.email, roles);
    await this.db.query(
      `UPDATE usuarios SET refresh_token_hash = $2 WHERE id = $1`,
      [user.id, this.hash(tokens.refreshToken)],
    );
    return tokens;
  }

  // ----------------------------------------------------------- LOGOUT
  async logout(userId: string) {
    await this.db.query(
      `UPDATE usuarios SET refresh_token_hash = NULL WHERE id = $1`,
      [userId],
    );
    return { message: 'Sesión cerrada' };
  }

  // --------------------------------------------------------------- ME
  async me(userId: string) {
    const { rows } = await this.db.query(
      `SELECT id, email, nombre, apellido_paterno, apellido_materno, telefono
         FROM usuarios WHERE id = $1`,
      [userId],
    );
    const jefe = await this.db.query(
      `SELECT carrera FROM jefes_carrera WHERE usuario_id = $1`,
      [userId],
    );
    return {
      ...rows[0],
      roles: await this.obtenerRoles(userId),
      carrera: jefe.rows[0]?.carrera ?? null,
    };
  }

  // ----------------------------------------- SOLICITAR RECUPERACIÓN
  async solicitarRecuperacion(email: string) {
    const mensaje = {
      message:
        'Si el correo está registrado, recibirás un enlace para recuperar tu contraseña.',
    };

    const { rows } = await this.db.query<{
      id: string;
      email: string;
      activo: boolean;
    }>(
      `SELECT id, email, activo
         FROM usuarios
        WHERE LOWER(email) = LOWER($1)`,
      [email],
    );

    const usuario = rows[0];

    if (!usuario || !usuario.activo) {
      return mensaje;
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = this.hash(token);

    const minutosConfigurados = Number(
      this.config.get('PASSWORD_RESET_EXPIRES_MINUTES', '30'),
    );

    const minutos =
      Number.isFinite(minutosConfigurados) && minutosConfigurados > 0
        ? minutosConfigurados
        : 30;

    const expiracion = new Date(Date.now() + minutos * 60 * 1000);

    const { rows: tokens } = await this.db.query<{ id: string }>(
      `INSERT INTO password_reset_tokens
         (usuario_id, token_hash, expires_at)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [usuario.id, tokenHash, expiracion],
    );

    try {
      await this.mail.enviarRecuperacion(usuario.email, token);
    } catch {
      // Eliminar el token si no fue posible enviar el correo
      await this.db.query(
        `DELETE FROM password_reset_tokens WHERE id = $1`,
        [tokens[0].id],
      );
      throw new BadRequestException(
        'No fue posible procesar la recuperación en este momento.',
      );
    }

    return mensaje;
  }

  // ----------------------------------------- RESTABLECER CONTRASEÑA
  async restablecerPassword(token: string, nuevaPassword: string) {
    const tokenHash = this.hash(token);

    const { rows } = await this.db.query<PasswordResetRow>(
      `SELECT id, usuario_id, expires_at, used_at
         FROM password_reset_tokens
        WHERE token_hash = $1`,
      [tokenHash],
    );

    const registro = rows[0];

    if (
      !registro ||
      registro.used_at ||
      new Date(registro.expires_at).getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'El enlace de recuperación es inválido o ha expirado.',
      );
    }

    const nuevoHash = await bcrypt.hash(nuevaPassword, 12);

    // Actualización atómica: la contraseña solo cambia si el token
    // continúa vigente y no ha sido utilizado por otra solicitud.
    const { rows: actualizados } = await this.db.query<{ id: string }>(
      `WITH token_consumido AS (
         UPDATE password_reset_tokens
            SET used_at = NOW()
          WHERE id = $1
            AND used_at IS NULL
            AND expires_at > NOW()
          RETURNING usuario_id
       ),
       usuario_actualizado AS (
         UPDATE usuarios
            SET password_hash = $2,
                refresh_token_hash = NULL
          WHERE id IN (
            SELECT usuario_id FROM token_consumido
          )
            AND activo = TRUE
          RETURNING id
       )
       SELECT id FROM usuario_actualizado`,
      [registro.id, nuevoHash],
    );

    if (actualizados.length === 0) {
      throw new BadRequestException(
        'El enlace de recuperación es inválido o ha expirado.',
      );
    }

    await this.db.query(
      `UPDATE password_reset_tokens
          SET used_at = NOW()
        WHERE usuario_id = $1
          AND used_at IS NULL`,
      [registro.usuario_id],
    );

    return {
      message: 'Tu contraseña se actualizó correctamente.',
    };
  }

  // --------------------------------------------------------- HELPERS
  private async obtenerRoles(userId: string): Promise<string[]> {
    const { rows } = await this.db.query<{ codigo: string }>(
      `SELECT r.codigo FROM roles_usuarios ru
         JOIN roles r ON r.id = ru.rol_id
        WHERE ru.usuario_id = $1`,
      [userId],
    );
    return rows.map((r) => r.codigo);
  }

  private async emitirTokens(userId: string, email: string, roles: string[]) {
    const accessPayload: JwtPayload = {
      sub: userId,
      user_id: userId,
      email,
      roles,
    };
    const refreshPayload: RefreshPayload = {
      sub: userId,
      user_id: userId,
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(accessPayload, {
        secret: this.config.getOrThrow('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get('JWT_ACCESS_EXPIRES', '15m') as any,
      }),
      this.jwt.signAsync(refreshPayload, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_EXPIRES', '7d') as any,
      }),
    ]);
    return { accessToken, refreshToken };
  }

  /** SHA-256 (bcrypt trunca a 72 bytes y un JWT es más largo) */
  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
