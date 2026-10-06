import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

interface CacheEntry {
  permisos: string[];
  expira: number;
}

/**
 * Resuelve los permisos a partir de los roles. Usa caché en memoria (60 s).
 * Nota: los roles viajan en el token, por lo que un cambio de roles
 * se refleja hasta que expire el accessToken (15 min por defecto).
 */
@Injectable()
export class PermisosService {
  private readonly TTL_MS = 60_000;
  private cache = new Map<string, CacheEntry>();

  constructor(private readonly db: DatabaseService) {}

  async porRoles(roles: string[]): Promise<string[]> {
    if (!roles.length) return [];
    const key = [...roles].sort().join('|');

    const hit = this.cache.get(key);
    if (hit && hit.expira > Date.now()) return hit.permisos;

    const { rows } = await this.db.query<{ codigo: string }>(
      `SELECT DISTINCT p.codigo
         FROM roles r
         JOIN roles_permisos rp ON rp.rol_id = r.id
         JOIN permisos p        ON p.id = rp.permiso_id
        WHERE r.codigo = ANY($1::text[])`,
      [roles],
    );
    const permisos = rows.map((r) => r.codigo);
    this.cache.set(key, { permisos, expira: Date.now() + this.TTL_MS });
    return permisos;
  }

  limpiarCache() {
    this.cache.clear();
  }
}