import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { PasswordService } from '../../common/security/password.service';
import { AuditService, normalizarIp } from '../audit/audit.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { CerrarPeriodoDto } from '../operaciones/dto/operaciones.dto';
export const NOTA_APROBATORIA = 70;
const SEMESTRE_MAX = 12;
const ETIQUETA = { 'ENE-JUN': 'ENERO - JUNIO', 'AGO-DIC': 'AGOSTO - DICIEMBRE' } as const;

export interface PeriodoRow {
  id: number;
  tipo: 'ENE-JUN' | 'AGO-DIC';
  anio: number;
  nombre: string;
  activo: boolean;
  abierto_en: Date;
  cerrado_en: Date | null;
}
const conEtiqueta = (p: PeriodoRow) => ({ ...p, etiqueta: `${ETIQUETA[p.tipo]} ${p.anio}` });

type TipoPeriodo = 'ENE-JUN' | 'AGO-DIC';

/** Periodo inmediato siguiente: ENE-JUN X -> AGO-DIC X ; AGO-DIC X -> ENE-JUN X+1 */
export function siguientePeriodo(u: { tipo: TipoPeriodo; anio: number }): { tipo: TipoPeriodo; anio: number } {
  return u.tipo === 'ENE-JUN' ? { tipo: 'AGO-DIC', anio: u.anio } : { tipo: 'ENE-JUN', anio: u.anio + 1 };
}
const etiquetaDe = (p: { tipo: TipoPeriodo; anio: number }) => `${ETIQUETA[p.tipo]} ${p.anio}`;

const ULTIMO_SQL = `SELECT tipo, anio FROM periodos ORDER BY anio DESC, (tipo = 'AGO-DIC') DESC LIMIT 1`;

type Consultable = { query: (texto: string, params?: any[]) => Promise<any> };

@Injectable()
export class PeriodosService {
  constructor(
    private readonly db: DatabaseService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  async activo() {
    const { rows } = await this.db.query<PeriodoRow>(`SELECT * FROM periodos WHERE activo`);
    return rows[0] ? conEtiqueta(rows[0]) : null;
  }

  /** Para crear grupos: falla si no hay periodo abierto */
  async activoOrFail() {
    const p = await this.activo();
    if (!p) throw new ConflictException('No hay un periodo activo. El administrador debe abrir uno.');
    return p;
  }

  async listar() {
    const { rows } = await this.db.query<PeriodoRow>(`SELECT * FROM periodos ORDER BY anio DESC, tipo DESC`);
    return rows.map(conEtiqueta);
  }

  // ------------------------------------------------------------ abrir
    /** Siguiente periodo permitido (null = no hay historial: cualquiera desde el año en curso) */
  async siguiente() {
    const { rows } = await this.db.query<{ tipo: TipoPeriodo; anio: number }>(ULTIMO_SQL);
    if (!rows[0]) return null;
    const s = siguientePeriodo(rows[0]);
    return { ...s, etiqueta: etiquetaDe(s) };
  }

  async abrir(tipo: TipoPeriodo, anio: number, user: AuthUser, ip?: string) {
    if (anio < new Date().getFullYear()) {
      throw new BadRequestException('No puedes abrir un periodo de un año anterior al año en curso');
    }
    const nombre = `${tipo} ${anio}`;

    const creado = await this.db
      .transaction(
        async (c) => {
          // Un solo "abrir" a la vez
          await c.query(`SELECT pg_advisory_xact_lock(hashtext('periodos:abrir'))`);

          if ((await c.query(`SELECT 1 FROM periodos WHERE activo`)).rowCount) {
            throw new ConflictException('Ya hay un periodo activo. Ciérralo antes de abrir uno nuevo.');
          }
          // No duplicidad: ya fue abierto y cerrado
          if ((await c.query(`SELECT 1 FROM periodos WHERE tipo = $1 AND anio = $2`, [tipo, anio])).rowCount) {
            throw new ConflictException(`El periodo ${etiquetaDe({ tipo, anio })} ya fue utilizado y no puede volver a abrirse.`);
          }
          // Continuidad: solo el periodo inmediato siguiente al último registrado
          const ultimo = (await c.query<{ tipo: TipoPeriodo; anio: number }>(ULTIMO_SQL)).rows[0];
          if (ultimo) {
            const esperado = siguientePeriodo(ultimo);
            if (esperado.tipo !== tipo || esperado.anio !== anio) {
              throw new ConflictException(
                `Solo puedes abrir ${etiquetaDe(esperado)}, que es el periodo inmediato siguiente a ${etiquetaDe(ultimo)}.`,
              );
            }
          }
          const { rows } = await c.query<PeriodoRow>(
            `INSERT INTO periodos (tipo, anio, nombre, abierto_por) VALUES ($1,$2,$3,$4) RETURNING *`,
            [tipo, anio, nombre, user.userId],
          );
          return rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar('PERIODO_ABIERTO', { periodo: nombre },
      { modulo: 'operaciones', usuarioId: user.userId, email: user.email, ip: normalizarIp(ip) });
    return conEtiqueta(creado);
  }

  // ------------------------------------------------------- conteos / vista previa
  private async contar(q: Consultable, nombre: string) {
    const r = await q.query(
      `SELECT
         (SELECT COUNT(*)::int FROM grupos WHERE activo AND periodo = $1) AS "gruposCerrados",
         (SELECT COUNT(DISTINCT profesor_id)::int FROM grupos
           WHERE activo AND periodo = $1 AND profesor_id IS NOT NULL) AS "profesoresLiberados",
         (SELECT COUNT(DISTINCT i.estudiante_id)::int
            FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
            JOIN estudiantes e ON e.id = i.estudiante_id
           WHERE g.activo AND g.periodo = $1 AND e.estatus = 'ACTIVO' AND e.semestre < $2) AS "alumnosPromovidos",
         (SELECT COUNT(DISTINCT i.estudiante_id)::int
            FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
            JOIN estudiantes e ON e.id = i.estudiante_id
           WHERE g.activo AND g.periodo = $1 AND e.estatus = 'ACTIVO' AND e.semestre >= $2) AS "alumnosEnSemestre12",
         (SELECT COUNT(*)::int FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
            JOIN calificaciones c ON c.inscripcion_id = i.id
           WHERE g.activo AND g.periodo = $1 AND c.final >= $3) AS "materiasAlKardex",
         (SELECT COUNT(*)::int FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
            LEFT JOIN calificaciones c ON c.inscripcion_id = i.id
           WHERE g.activo AND g.periodo = $1 AND (c.final IS NULL OR c.final < $3)) AS "materiasOmitidas",
         (SELECT COUNT(*)::int FROM solicitudes s
           WHERE s.estatus IN ('PENDIENTE','EN_REVISION')
             AND s.grupo_id IN (SELECT id FROM grupos WHERE activo AND periodo = $1)) AS "solicitudesCanceladas"`,
      [nombre, SEMESTRE_MAX, NOTA_APROBATORIA],
    );
    return r.rows[0] as Record<string, number>;
  }

  async vistaPrevia() {
    const p = await this.activo();
    if (!p) {
      return {
        periodo: null, gruposCerrados: 0, profesoresLiberados: 0, alumnosPromovidos: 0,
        alumnosEnSemestre12: 0, materiasAlKardex: 0, materiasOmitidas: 0, solicitudesCanceladas: 0,
      };
    }
    return { periodo: p.etiqueta, ...(await this.contar(this.db, p.nombre)) };
  }

  // ------------------------------------------------------------ cerrar
  private async confirmar(user: AuthUser, password: string) {
    const { rows } = await this.db.query(`SELECT password_hash FROM usuarios WHERE id = $1 AND activo`, [user.userId]);
    if (!rows[0] || !(await this.passwords.verificar(rows[0].password_hash, password))) {
      throw new ForbiddenException('Confirmación de contraseña incorrecta');
    }
  }

  async cerrar(dto: CerrarPeriodoDto, user: AuthUser, ip?: string) {
    await this.confirmar(user, dto.passwordConfirmacion);

    const res = await this.db
      .transaction(
        async (c) => {
          const p = (await c.query<PeriodoRow>(`SELECT * FROM periodos WHERE activo FOR UPDATE`)).rows[0];
          if (!p) throw new ConflictException('No hay un periodo activo que cerrar');

          const resumen = await this.contar(c, p.nombre);

          // 1) Kárdex: solo aprobadas, con el semestre que cursaron (ANTES de promover)
          await c.query(
            `INSERT INTO kardex_historial
               (estudiante_id, grupo_id, materia_id, periodo, clave, materia, semestre_cursado, final, detalle)
             SELECT i.estudiante_id, g.id, g.materia_id, g.periodo, g.clave, g.materia, e.semestre, ca.final,
                    jsonb_build_object(
                      'parcial_1', ca.parcial_1, 'parcial_2', ca.parcial_2, 'parcial_3', ca.parcial_3,
                      'parcial_4', ca.parcial_4, 'parcial_5', ca.parcial_5, 'observaciones', ca.observaciones)
               FROM grupos g
               JOIN inscripciones_grupos i ON i.grupo_id = g.id
               JOIN estudiantes e          ON e.id = i.estudiante_id
               JOIN calificaciones ca      ON ca.inscripcion_id = i.id
              WHERE g.activo AND g.periodo = $1 AND ca.final >= $2
             ON CONFLICT (estudiante_id, periodo, clave) DO NOTHING`,
            [p.nombre, NOTA_APROBATORIA],
          );

          // 2) Promoción: +1 semestre (máximo 12) a alumnos activos inscritos en el periodo
          await c.query(
            `UPDATE estudiantes e SET semestre = e.semestre + 1
              WHERE e.estatus = 'ACTIVO' AND e.semestre < $2
                AND EXISTS (SELECT 1 FROM inscripciones_grupos i JOIN grupos g ON g.id = i.grupo_id
                             WHERE i.estudiante_id = e.id AND g.activo AND g.periodo = $1)`,
            [p.nombre, SEMESTRE_MAX],
          );

          // 3) Solicitudes pendientes de esos grupos: quedarían sin profesor, se cancelan
          await c.query(
            `UPDATE solicitudes
                SET estatus = 'CANCELADA', respuesta = 'Cancelada automáticamente por el cierre de periodo'
              WHERE estatus IN ('PENDIENTE','EN_REVISION')
                AND grupo_id IN (SELECT id FROM grupos WHERE activo AND periodo = $1)`,
            [p.nombre],
          );

          // 4) Cierra grupos y libera la carga docente (el profesor previo queda en audit_logs)
          await c.query(`UPDATE grupos SET activo = FALSE, profesor_id = NULL WHERE activo AND periodo = $1`, [p.nombre]);

          // 5) Periodo cerrado
          await c.query(`UPDATE periodos SET activo = FALSE, cerrado_en = NOW(), cerrado_por = $2 WHERE id = $1`,
            [p.id, user.userId]);

          await c.query(
            `INSERT INTO audit_logs (tabla, registro_id, accion, new_data, usuario_id, ip_origen)
             VALUES ('operaciones', 'CERRAR_PERIODO', 'INSERT', $1::jsonb, $2, NULLIF($3::text, '')::inet)`,
            [JSON.stringify({ operacion: 'CERRAR_PERIODO', periodo: p.nombre, motivo: dto.motivo, ...resumen }),
             user.userId, normalizarIp(ip)],
          );
          return { periodo: conEtiqueta(p).etiqueta, ...resumen };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar('PERIODO_CERRADO', { periodo: res.periodo, motivo: dto.motivo },
      { modulo: 'operaciones', usuarioId: user.userId, email: user.email, ip: normalizarIp(ip) });
    return res;
  }
}