import {BadRequestException,ForbiddenException,Injectable, NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { UpdateCalificacionDto } from './dto/update-calificacion.dto';
import { PerfilesService } from '../perfiles/perfiles.service';

// Campo del DTO -> columna SQL (lista blanca, evita inyección por nombre de columna)
const COLUMNAS: Record<keyof UpdateCalificacionDto, string> = {
  parcial1: 'parcial_1',
  parcial2: 'parcial_2',
  parcial3: 'parcial_3',
  final: 'final',
  observaciones: 'observaciones',
};

@Injectable()
export class CalificacionesService {
  constructor(
  private readonly db: DatabaseService,
  private readonly perfiles: PerfilesService,
) {}

  async mias(user: AuthUser) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    const { rows } = await this.db.query(
      `SELECT g.id AS grupo_id, g.clave, g.materia, g.periodo, g.activo AS grupo_activo,
            c.parcial_1, c.parcial_2, c.parcial_3, c.final, c.observaciones
         FROM inscripciones_grupos i
         JOIN grupos g ON g.id = i.grupo_id
    LEFT JOIN calificaciones c ON c.inscripcion_id = i.id
        WHERE i.estudiante_id = $1
     ORDER BY g.periodo DESC, g.materia`,
      [estudianteId],
    );
    return rows;
  }

    async actualizar(
    id: number,
    dto: UpdateCalificacionDto,
    user: AuthUser,
    ip?: string,
  ) {
    // 1) Obtener el profesor asignado al grupo de esta calificación
    const { rows } = await this.db.query<{
      profesor_usuario_id: string | null;
      profesor_activo: boolean | null;
      grupo_activo: boolean;
    }>(
      `SELECT p.usuario_id AS profesor_usuario_id, p.activo AS profesor_activo,
              g.activo AS grupo_activo
         FROM calificaciones c
         JOIN inscripciones_grupos i ON i.id = c.inscripcion_id
         JOIN grupos g               ON g.id = i.grupo_id
    LEFT JOIN profesores p           ON p.id = g.profesor_id
        WHERE c.id = $1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('Calificación no encontrada');

    // 2) Autorización a nivel de recurso:
    //    ADMIN (editar_todas) o profesor ACTIVO asignado al grupo
    const puedeEditarTodas = user.permisos.includes('calificaciones:editar_todas');
    const g = rows[0];
    const esProfesorAsignado =
      g.profesor_usuario_id === user.userId && g.profesor_activo === true;

    if (!puedeEditarTodas && !esProfesorAsignado) {
      throw new ForbiddenException('No eres el profesor asignado a este grupo');
    }

    // 2b) Grupo cerrado: solo un administrador puede modificarlo
    if (!puedeEditarTodas && !g.grupo_activo) {
      throw new ForbiddenException('El grupo está cerrado; solo un administrador puede modificarlo');
    }

    // 3) UPDATE dinámico solo con los campos enviados
    const sets: string[] = [];
    const params: any[] = [];
    for (const [campo, columna] of Object.entries(COLUMNAS)) {
      const valor = (dto as any)[campo];
      if (valor !== undefined) {
        params.push(valor);
        sets.push(`${columna} = $${params.length}`);
      }
    }
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');

    params.push(user.userId);
    sets.push(`registrado_por = $${params.length}`);
    params.push(id);

    // 4) Transacción con contexto de auditoría (lo lee el trigger)
    return this.db.transaction(
      async (client) => {
        const res = await client.query(
          `UPDATE calificaciones SET ${sets.join(', ')}
            WHERE id = $${params.length}
        RETURNING id, inscripcion_id, parcial_1, parcial_2, parcial_3,
                  final, observaciones, updated_at`,
          params,
        );
        return res.rows[0];
      },
      { userId: user.userId, ip },
    );
  }
}

    