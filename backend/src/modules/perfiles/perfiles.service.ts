import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Injectable()
export class PerfilesService {
  constructor(private readonly db: DatabaseService) {}

  async estudianteId(userId: string): Promise<number> {
    const { rows } = await this.db.query<{ id: number }>(
      `SELECT id FROM estudiantes WHERE usuario_id = $1`,
      [userId],
    );
    if (!rows[0]) throw new ForbiddenException('Tu usuario no tiene perfil de estudiante');
    return rows[0].id;
  }

    /** Carrera que administra un jefe de carrera. null = sin restricción (admin u otros roles). */
  async carreraAlcance(user: AuthUser): Promise<string | null> {
    if (user.roles.includes('ADMIN') || !user.roles.includes('JEFE_CARRERA')) return null;
    const { rows } = await this.db.query<{ carrera: string }>(
      `SELECT carrera FROM jefes_carrera WHERE usuario_id = $1`,
      [user.userId],
    );
    if (!rows[0]) throw new ForbiddenException('No tienes una carrera asignada como jefe de carrera');
    return rows[0].carrera;
  }

  async profesorId(userId: string): Promise<number> {
    const { rows } = await this.db.query<{ id: number }>(
      `SELECT id FROM profesores WHERE usuario_id = $1 AND activo = TRUE`,
      [userId],
    );
    if (!rows[0]) throw new ForbiddenException('Tu usuario no tiene perfil de profesor activo');
    return rows[0].id;
  }

  /** Acceso a un grupo: gestores/ver_todas, o el profesor activo asignado. */
    /** Acceso a un grupo: gestores/ver_todas (limitados a su carrera si son jefes) o el profesor asignado. */
  async assertAccesoGrupo(grupoId: number, user: AuthUser): Promise<void> {
    const { rows } = await this.db.query<{
      usuario_id: string | null; activo: boolean | null; carrera: string;
    }>(
      `SELECT p.usuario_id, p.activo, g.carrera
         FROM grupos g LEFT JOIN profesores p ON p.id = g.profesor_id
        WHERE g.id = $1`,
      [grupoId],
    );
    if (!rows.length) throw new NotFoundException('Grupo no encontrado');

    const global =
      user.permisos.includes('calificaciones:ver_todas') ||
      user.permisos.includes('grupos:gestionar');
    if (global) {
      const alcance = await this.carreraAlcance(user);
      if (alcance && rows[0].carrera !== alcance) {
        throw new ForbiddenException('Este grupo pertenece a otra carrera');
      }
      return;
    }
    if (rows[0].usuario_id === user.userId && rows[0].activo) return;
    throw new ForbiddenException('No tienes acceso a este grupo');
  }
}