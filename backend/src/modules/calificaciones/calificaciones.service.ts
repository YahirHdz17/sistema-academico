import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { UpdateCalificacionDto } from './dto/update-calificacion.dto';
import { PerfilesService } from '../perfiles/perfiles.service';

const NOTA_APROBATORIA = 70;
const PARCIALES = [1, 2, 3, 4, 5] as const;

/** Promedio de los parciales capturados. Si alguno es 0 (reprobado) => 0. Sin parciales => null */
function calcularFinal(parciales: (number | null)[]): number | null {
  const cap = parciales.filter((p): p is number => p !== null);
  if (!cap.length) return null;
  if (cap.some((p) => p < NOTA_APROBATORIA)) return 0;
  return Math.round((cap.reduce((a, b) => a + b, 0) / cap.length) * 100) / 100;
}

@Injectable()
export class CalificacionesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
  ) {}

    /** Kárdex oficial: materias aprobadas de periodos cerrados + las que cursa actualmente */
  async mias(user: AuthUser) {
    const estudianteId = await this.perfiles.estudianteId(user.userId);
    const { rows } = await this.db.query(
      `SELECT * FROM (
         SELECT g.id AS grupo_id, g.clave, g.materia, g.periodo, g.activo AS grupo_activo, TRUE AS en_curso,
                c.parcial_1, c.parcial_2, c.parcial_3, c.parcial_4, c.parcial_5, c.final, c.observaciones
           FROM inscripciones_grupos i
           JOIN grupos g ON g.id = i.grupo_id
      LEFT JOIN calificaciones c ON c.inscripcion_id = i.id
          WHERE i.estudiante_id = $1 AND g.activo
         UNION ALL
         SELECT k.grupo_id, k.clave, k.materia, k.periodo, FALSE, FALSE,
                (k.detalle->>'parcial_1')::numeric, (k.detalle->>'parcial_2')::numeric,
                (k.detalle->>'parcial_3')::numeric, (k.detalle->>'parcial_4')::numeric,
                (k.detalle->>'parcial_5')::numeric, k.final, k.detalle->>'observaciones'
           FROM kardex_historial k WHERE k.estudiante_id = $1
       ) t
     ORDER BY substring(t.periodo from '\\d{4}$')::int DESC NULLS LAST,
              (t.periodo LIKE 'AGO-DIC%') DESC, t.materia`,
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

    // 2) Autorización a nivel de recurso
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

    const tocaParciales = PARCIALES.some((n) => (dto as any)[`parcial${n}`] !== undefined);
    if (!tocaParciales && dto.observaciones === undefined) {
      throw new BadRequestException('No hay campos para actualizar');
    }

    // 3) Transacción con contexto de auditoría (lo lee el trigger)
    return this.db.transaction(
      async (client) => {
        const sets: string[] = [];
        const params: any[] = [];

        if (tocaParciales) {
          // Valores actuales (bloqueados) + los enviados
          const actual = await client.query(
            `SELECT parcial_1, parcial_2, parcial_3, parcial_4, parcial_5
               FROM calificaciones WHERE id = $1 FOR UPDATE`,
            [id],
          );
          const fila = actual.rows[0];

          const valores: (number | null)[] = PARCIALES.map((n) => {
            const enviado = (dto as any)[`parcial${n}`];
            const v = enviado !== undefined ? enviado : fila[`parcial_${n}`];
            if (v === null || v === undefined) return null;
            const num = Number(v);
            return num < NOTA_APROBATORIA ? 0 : num; // < 70 => 0 automático
          });

          PARCIALES.forEach((n, i) => {
            params.push(valores[i]);
            sets.push(`parcial_${n} = $${params.length}`);
          });
          params.push(calcularFinal(valores));
          sets.push(`final = $${params.length}`);
        }

        if (dto.observaciones !== undefined) {
          params.push(dto.observaciones);
          sets.push(`observaciones = $${params.length}`);
        }

        params.push(user.userId);
        sets.push(`registrado_por = $${params.length}`);
        params.push(id);

        const res = await client.query(
          `UPDATE calificaciones SET ${sets.join(', ')}
            WHERE id = $${params.length}
        RETURNING id, inscripcion_id, parcial_1, parcial_2, parcial_3, parcial_4, parcial_5,
                  final, observaciones, updated_at`,
          params,
        );
        return res.rows[0];
      },
      { userId: user.userId, ip },
    );
  }
}