import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { PermisosService } from '../auth/permisos.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';

@Injectable()
export class RolesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly permisosService: PermisosService,
  ) {}

  async listar() {
    const { rows } = await this.db.query(
      `SELECT r.id, r.codigo, r.nombre, r.descripcion,
              COALESCE(array_agg(p.codigo ORDER BY p.codigo) FILTER (WHERE p.codigo IS NOT NULL), '{}') AS permisos,
              (SELECT COUNT(*)::int FROM roles_usuarios ru WHERE ru.rol_id = r.id) AS usuarios
         FROM roles r
    LEFT JOIN roles_permisos rp ON rp.rol_id = r.id
    LEFT JOIN permisos p        ON p.id = rp.permiso_id
     GROUP BY r.id ORDER BY r.id`,
    );
    return rows;
  }

  async permisos() {
    const { rows } = await this.db.query(
      `SELECT id, codigo, modulo, descripcion FROM permisos ORDER BY modulo, codigo`,
    );
    return rows;
  }

  async actualizarPermisos(rolId: number, codigos: string[], user: AuthUser, ip?: string) {
    const rol = await this.db.query(`SELECT codigo FROM roles WHERE id = $1`, [rolId]);
    if (!rol.rows[0]) throw new NotFoundException('Rol no encontrado');
    if (rol.rows[0].codigo === 'ADMIN') {
      throw new ForbiddenException('Los permisos del rol ADMIN no se pueden modificar (evita bloqueos)');
    }

    const validos = await this.db.query(
      `SELECT COUNT(*)::int AS n FROM permisos WHERE codigo = ANY($1::text[])`,
      [codigos],
    );
    if (validos.rows[0].n !== new Set(codigos).size) {
      throw new BadRequestException('Alguno de los permisos no existe');
    }

    await this.db
      .transaction(
        async (c) => {
          await c.query(
            `DELETE FROM roles_permisos
              WHERE rol_id = $1
                AND permiso_id NOT IN (SELECT id FROM permisos WHERE codigo = ANY($2::text[]))`,
            [rolId, codigos],
          );
          await c.query(
            `INSERT INTO roles_permisos (rol_id, permiso_id)
             SELECT $1, id FROM permisos WHERE codigo = ANY($2::text[])
             ON CONFLICT DO NOTHING`,
            [rolId, codigos],
          );
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    this.permisosService.limpiarCache();
    return { rolId, permisos: codigos };
  }
}