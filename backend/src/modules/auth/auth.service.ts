import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, timingSafeEqual } from 'crypto';
import { DatabaseService } from '../../database/database.service';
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

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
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
    const jefe = await this.db.query(`SELECT carrera FROM jefes_carrera WHERE usuario_id = $1`, [userId]);
    return {
      ...rows[0],
      roles: await this.obtenerRoles(userId),
      carrera: jefe.rows[0]?.carrera ?? null,
    };
  }

  // --------------------------------------------------------- helpers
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