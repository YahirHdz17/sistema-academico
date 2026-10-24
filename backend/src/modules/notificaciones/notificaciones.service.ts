import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Injectable()
export class NotificacionesService {
  constructor(private readonly db: DatabaseService) {}

  /** Se usa dentro de la transacción del llamador */
  crear(c: PoolClient, usuarioId: string, titulo: string, mensaje?: string, enlace?: string) {
    return c.query(
      `INSERT INTO notificaciones (usuario_id, titulo, mensaje, enlace) VALUES ($1,$2,$3,$4)`,
      [usuarioId, titulo.slice(0, 150), mensaje ?? null, enlace ?? null],
    );
  }

  async mias(user: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT id, titulo, mensaje, enlace, leida, created_at
         FROM notificaciones WHERE usuario_id = $1
     ORDER BY created_at DESC LIMIT 30`,
      [user.userId],
    );
    const n = await this.db.query(
      `SELECT COUNT(*)::int AS n FROM notificaciones WHERE usuario_id = $1 AND NOT leida`,
      [user.userId],
    );
    return { data: rows, noLeidas: n.rows[0].n };
  }

  async leer(id: number, user: AuthUser) {
    await this.db.query(`UPDATE notificaciones SET leida = TRUE WHERE id = $1 AND usuario_id = $2`, [id, user.userId]);
    return { ok: true };
  }

  async leerTodas(user: AuthUser) {
    await this.db.query(`UPDATE notificaciones SET leida = TRUE WHERE usuario_id = $1 AND NOT leida`, [user.userId]);
    return { ok: true };
  }
}