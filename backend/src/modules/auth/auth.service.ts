import {
  BadRequestException, HttpException, Injectable, UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { DatabaseService } from '../../database/database.service';
import { MailService } from './mail.service';
import { AuditService, normalizarIp } from '../audit/audit.service';
import { PasswordService } from '../../common/security/password.service';
import { JwtPayload, RefreshPayload } from '../../common/interfaces/auth.interfaces';
import { buildSet } from '../../common/utils/sql';
import { mapDbError } from '../../common/utils/db-errors';
import { CambiarPasswordDto, LoginDto, UpdatePerfilDto } from './dto/auth.dto';

const MAX_INTENTOS = 4;
const BLOQUEO_MIN = 30;

interface UsuarioRow {
  id: string;
  email: string;
  password_hash: string;
  nombre: string;
  apellido_paterno: string;
  activo: boolean;
  refresh_token_hash: string | null;
  bloqueado_hasta: Date | null;
  debe_cambiar_password: boolean;
}

interface PasswordResetRow {
  id: string;
  usuario_id: string;
  expires_at: Date;
  used_at: Date | null;
}

const MAP_PERFIL = {
  nombre: 'nombre',
  apellidoPaterno: 'apellido_paterno',
  apellidoMaterno: 'apellido_materno',
  telefono: 'telefono',
};

@Injectable()
export class AuthService {
  private readonly intentosPorCorreo = new Map<string, number[]>();
  private dummyHash?: string;

  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
  ) {}

  /** Hash falso (Argon2id) para igualar tiempos cuando el correo no existe */
  private async dummy(): Promise<string> {
    return (this.dummyHash ??= await this.passwords.hash('contrasena-falsa-no-usar'));
  }

  // ------------------------------------------------------------ LOGIN
  async login(dto: LoginDto, ip: string, userAgent?: string) {
    const email = dto.email;
    const ipN = normalizarIp(ip);
    const ctx = { email, ip: ipN, modulo: 'auth' };

    // Anti-bots: sin User-Agent o con el honeypot lleno
    if (!userAgent) {
      await this.audit.registrar('LOGIN_RECHAZADO', { motivo: 'sin_user_agent' }, ctx);
      throw new BadRequestException('Petición no válida');
    }
    if (dto.website) {
      await this.audit.registrar('LOGIN_RECHAZADO', { motivo: 'honeypot' }, ctx);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    this.limitarPorCorreo(email);

    const { rows } = await this.db.query<UsuarioRow>(
      `SELECT id, email, password_hash, nombre, apellido_paterno, activo, refresh_token_hash,
              bloqueado_hasta, debe_cambiar_password
         FROM usuarios WHERE LOWER(email) = LOWER($1)`,
      [email],
    );
    const user = rows[0];

    // Cuenta bloqueada
    if (user?.bloqueado_hasta && user.bloqueado_hasta > new Date()) {
      const min = Math.ceil((+user.bloqueado_hasta - Date.now()) / 60000);
      await this.audit.registrar('LOGIN_BLOQUEADO', { minutosRestantes: min }, { ...ctx, usuarioId: user.id });
      throw new HttpException(
        { statusCode: 423, message: `Cuenta bloqueada por intentos fallidos. Intenta de nuevo en ${min} min.` },
        423,
      );
    }

    // Turnstile a partir del segundo fallo reciente
    if ((await this.fallosRecientes(email, ipN)) >= 2) {
      if (!(await this.verificarTurnstile(dto.turnstileToken, ipN))) {
        throw new UnauthorizedException({
          statusCode: 401,
          message: 'Completa la verificación de seguridad para continuar',
          requiereCaptcha: true,
        });
      }
    }

    const ok = await this.passwords.verificar(user?.password_hash ?? (await this.dummy()), dto.password);

    if (!user || !ok || !user.activo) {
      await this.audit.registrar(
        'LOGIN_FALLIDO',
        { motivo: !user ? 'correo_inexistente' : !ok ? 'password' : 'inactivo' },
        { ...ctx, usuarioId: user?.id },
      );

      if (user) {
        const upd = await this.db.query<{ bloqueado_hasta: Date | null }>(
          `UPDATE usuarios SET
             bloqueado_hasta   = CASE WHEN intentos_fallidos + 1 >= ${MAX_INTENTOS}
                                      THEN NOW() + INTERVAL '${BLOQUEO_MIN} minutes' END,
             intentos_fallidos = CASE WHEN intentos_fallidos + 1 >= ${MAX_INTENTOS}
                                      THEN 0 ELSE intentos_fallidos + 1 END
           WHERE id = $1
           RETURNING bloqueado_hasta`,
          [user.id],
        );
        if (upd.rows[0]?.bloqueado_hasta) {
          await this.audit.registrar('CUENTA_BLOQUEADA', { minutos: BLOQUEO_MIN }, { ...ctx, usuarioId: user.id });
          throw new HttpException(
            {
              statusCode: 423,
              message: `Cuenta bloqueada por intentos fallidos. Intenta de nuevo en ${BLOQUEO_MIN} min.`,
            },
            423,
          );
        }
      }

      const fallos = await this.fallosRecientes(email, ipN);
      throw new UnauthorizedException({
        statusCode: 401,
        message: 'Credenciales inválidas',
        requiereCaptcha: this.captchaActivo() && fallos >= 2,
      });
    }

    // Migración transparente: bcrypt -> Argon2id (solo con contraseña correcta y cuenta activa)
    if (this.passwords.necesitaRehash(user.password_hash)) {
      await this.db.query(`UPDATE usuarios SET password_hash = $2 WHERE id = $1`, [
        user.id,
        await this.passwords.hash(dto.password),
      ]);
    }

    const roles = await this.obtenerRoles(user.id);
    const tokens = await this.emitirTokens(user.id, user.email, roles);

    await this.db.query(
      `UPDATE usuarios
          SET refresh_token_hash = $2, ultimo_login = NOW(),
              intentos_fallidos = 0, bloqueado_hasta = NULL
        WHERE id = $1`,
      [user.id, this.hash(tokens.refreshToken)],
    );
    await this.audit.registrar('LOGIN_OK', {}, { ...ctx, usuarioId: user.id });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        nombre: `${user.nombre} ${user.apellido_paterno}`,
        roles,
        debeCambiarPassword: user.debe_cambiar_password,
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
      await this.db.query(`UPDATE usuarios SET refresh_token_hash = NULL WHERE id = $1`, [user.id]);
      throw new UnauthorizedException('Refresh token revocado');
    }

    const roles = await this.obtenerRoles(user.id);
    const tokens = await this.emitirTokens(user.id, user.email, roles);
    await this.db.query(`UPDATE usuarios SET refresh_token_hash = $2 WHERE id = $1`, [
      user.id,
      this.hash(tokens.refreshToken),
    ]);
    return tokens;
  }

  // ----------------------------------------------------------- LOGOUT
  async logout(userId: string) {
    await this.db.query(`UPDATE usuarios SET refresh_token_hash = NULL WHERE id = $1`, [userId]);
    return { message: 'Sesión cerrada' };
  }

  // --------------------------------------------------------------- ME
  async me(userId: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.telefono,
              u.debe_cambiar_password,
              (SELECT row_to_json(x) FROM (
                 SELECT e.matricula AS numero_control, e.carrera, e.semestre
                   FROM estudiantes e WHERE e.usuario_id = u.id) x) AS estudiante,
              (SELECT row_to_json(x) FROM (
                 SELECT p.numero_empleado, p.departamento, p.especialidad
                   FROM profesores p WHERE p.usuario_id = u.id) x) AS profesor,
              (SELECT j.carrera FROM jefes_carrera j WHERE j.usuario_id = u.id) AS carrera
         FROM usuarios u WHERE u.id = $1`,
      [userId],
    );
    return { ...rows[0], roles: await this.obtenerRoles(userId) };
  }

  // ------------------------------------------------- ACTUALIZAR PERFIL
  async actualizarPerfil(userId: string, dto: UpdatePerfilDto, ip?: string) {
    const limpio: UpdatePerfilDto = {
      nombre: dto.nombre?.trim(),
      apellidoPaterno: dto.apellidoPaterno?.trim(),
      apellidoMaterno: dto.apellidoMaterno?.trim(),
      telefono: dto.telefono,
    };
    const { sets, params } = buildSet(limpio, MAP_PERFIL);
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');
    params.push(userId);

    await this.db
      .transaction(
        (c) => c.query(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${params.length}`, params),
        { userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      'PERFIL_ACTUALIZADO',
      { campos: Object.keys(dto).filter((k) => (dto as any)[k] !== undefined) },
      { usuarioId: userId, ip: normalizarIp(ip), modulo: 'auth' },
    );
    return this.me(userId);
  }

  // ------------------------------------------------- CAMBIAR PASSWORD
  async cambiarPassword(userId: string, dto: CambiarPasswordDto, ip?: string) {
    const { rows } = await this.db.query<UsuarioRow>(
      `SELECT id, email, password_hash FROM usuarios WHERE id = $1 AND activo`,
      [userId],
    );
    const u = rows[0];
    if (!u) throw new UnauthorizedException('Sesión no válida');
    const ctx = { usuarioId: userId, email: u.email, ip: normalizarIp(ip), modulo: 'auth' };

    // Se responde 400 (no 401) para que el cliente no confunda esto con sesión vencida
    if (!(await this.passwords.verificar(u.password_hash, dto.passwordActual))) {
      await this.audit.registrar('PASSWORD_CAMBIO_FALLIDO', {}, ctx);
      throw new BadRequestException('La contraseña actual es incorrecta');
    }
    if (dto.passwordActual === dto.nuevaPassword) {
      throw new BadRequestException('La nueva contraseña debe ser distinta a la actual');
    }

    const nuevoHash = await this.passwords.hash(dto.nuevaPassword);
    const roles = await this.obtenerRoles(userId);
    // Se revocan las demás sesiones y se emite un par nuevo para esta
    const tokens = await this.emitirTokens(userId, u.email, roles);

    await this.db
      .transaction(
        (c) =>
          c.query(
            `UPDATE usuarios
                SET password_hash = $2, refresh_token_hash = $3, debe_cambiar_password = FALSE
              WHERE id = $1`,
            [userId, nuevoHash, this.hash(tokens.refreshToken)],
          ),
        { userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar('PASSWORD_CAMBIADA', {}, ctx);
    return { message: 'Contraseña actualizada', ...tokens };
  }

  // ----------------------------------------- SOLICITAR RECUPERACIÓN
  async solicitarRecuperacion(email: string) {
    const mensaje = {
      message: 'Si el correo está registrado, recibirás un enlace para recuperar tu contraseña.',
    };

    const { rows } = await this.db.query<{ id: string; email: string; activo: boolean }>(
      `SELECT id, email, activo FROM usuarios WHERE LOWER(email) = LOWER($1)`,
      [email],
    );
    const usuario = rows[0];
    if (!usuario || !usuario.activo) return mensaje;

    const token = randomBytes(32).toString('hex');
    const tokenHash = this.hash(token);

    const minutosConfigurados = Number(this.config.get('PASSWORD_RESET_EXPIRES_MINUTES', '30'));
    const minutos =
      Number.isFinite(minutosConfigurados) && minutosConfigurados > 0 ? minutosConfigurados : 30;
    const expiracion = new Date(Date.now() + minutos * 60 * 1000);

    const { rows: tokens } = await this.db.query<{ id: string }>(
      `INSERT INTO password_reset_tokens (usuario_id, token_hash, expires_at)
       VALUES ($1, $2, $3) RETURNING id`,
      [usuario.id, tokenHash, expiracion],
    );

    try {
      await this.mail.enviarRecuperacion(usuario.email, token);
    } catch {
      await this.db.query(`DELETE FROM password_reset_tokens WHERE id = $1`, [tokens[0].id]);
      throw new BadRequestException('No fue posible procesar la recuperación en este momento.');
    }

    await this.audit.registrar(
      'RECUPERACION_SOLICITADA',
      {},
      { usuarioId: usuario.id, email: usuario.email, modulo: 'auth' },
    );
    return mensaje;
  }

  // ----------------------------------------- RESTABLECER CONTRASEÑA
  async restablecerPassword(token: string, nuevaPassword: string, ip?: string) {
    const tokenHash = this.hash(token);

    const { rows } = await this.db.query<PasswordResetRow>(
      `SELECT id, usuario_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1`,
      [tokenHash],
    );
    const registro = rows[0];

    if (!registro || registro.used_at || new Date(registro.expires_at).getTime() <= Date.now()) {
      throw new BadRequestException('El enlace de recuperación es inválido o ha expirado.');
    }

    const nuevoHash = await this.passwords.hash(nuevaPassword);

    const { rows: actualizados } = await this.db.query<{ id: string }>(
      `WITH token_consumido AS (
         UPDATE password_reset_tokens SET used_at = NOW()
          WHERE id = $1 AND used_at IS NULL AND expires_at > NOW()
          RETURNING usuario_id
       ),
       usuario_actualizado AS (
         UPDATE usuarios
            SET password_hash = $2, refresh_token_hash = NULL, debe_cambiar_password = FALSE
          WHERE id IN (SELECT usuario_id FROM token_consumido) AND activo = TRUE
          RETURNING id
       )
       SELECT id FROM usuario_actualizado`,
      [registro.id, nuevoHash],
    );

    if (actualizados.length === 0) {
      throw new BadRequestException('El enlace de recuperación es inválido o ha expirado.');
    }

    await this.db.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE usuario_id = $1 AND used_at IS NULL`,
      [registro.usuario_id],
    );
    await this.audit.registrar(
      'PASSWORD_RESTABLECIDA',
      { via: 'enlace_correo' },
      { usuarioId: registro.usuario_id, ip: normalizarIp(ip), modulo: 'auth' },
    );

    return { message: 'Tu contraseña se actualizó correctamente.' };
  }

  // --------------------------------------------------------- HELPERS
  private captchaActivo(): boolean {
    return !!this.config.get<string>('TURNSTILE_SECRET_KEY');
  }

  /** Cuenta fallos de los últimos 15 min por correo o por IP */
  private async fallosRecientes(email: string, ip: string): Promise<number> {
    const { rows } = await this.db.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM eventos_seguridad
        WHERE evento = 'LOGIN_FALLIDO'
          AND created_at > NOW() - INTERVAL '15 minutes'
          AND (LOWER(email) = $1 OR host(ip) = $2)`,
      [email, ip],
    );
    return rows[0].n;
  }

  /** Sin TURNSTILE_SECRET_KEY configurada no se exige (desarrollo) */
  private async verificarTurnstile(token: string | undefined, ip: string): Promise<boolean> {
    const secret = this.config.get<string>('TURNSTILE_SECRET_KEY');
    if (!secret) return true;
    if (!token) return false;
    try {
      const body = new URLSearchParams({ secret, response: token });
      if (ip) body.set('remoteip', ip);
      const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body,
      });
      const j: any = await r.json();
      return j?.success === true;
    } catch {
      return false;
    }
  }

  /** Máx. 10 intentos por correo cada 10 minutos (además del límite por IP) */
  private limitarPorCorreo(email: string) {
    const ahora = Date.now();
    const ventana = 10 * 60_000;
    const lista = (this.intentosPorCorreo.get(email) ?? []).filter((t) => ahora - t < ventana);
    if (lista.length >= 10) {
      throw new HttpException(
        { statusCode: 429, message: 'Demasiados intentos para este correo. Intenta más tarde.' },
        429,
      );
    }
    lista.push(ahora);
    this.intentosPorCorreo.set(email, lista);
    if (this.intentosPorCorreo.size > 5000) this.intentosPorCorreo.clear();
  }

  private async obtenerRoles(userId: string): Promise<string[]> {
    const { rows } = await this.db.query<{ codigo: string }>(
      `SELECT r.codigo FROM roles_usuarios ru JOIN roles r ON r.id = ru.rol_id WHERE ru.usuario_id = $1`,
      [userId],
    );
    return rows.map((r) => r.codigo);
  }

  private async emitirTokens(userId: string, email: string, roles: string[]) {
    const accessPayload: JwtPayload = { sub: userId, user_id: userId, email, roles };
    const refreshPayload: RefreshPayload = { sub: userId, user_id: userId, type: 'refresh' };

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

  /** SHA-256 para los tokens (un JWT es más largo que el límite de 72 bytes de bcrypt) */
  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}