import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { PerfilesService } from '../perfiles/perfiles.service';
import { AuditService, normalizarIp } from '../audit/audit.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { normalizarTexto, parseCsv } from '../../common/utils/csv';
import {
  CreateMateriaDto, ImportarReticulaDto, ListReticulaQuery, UpdateMateriaDto,
} from './dto/reticula.dto';

const MAX_FILAS = 500;
const COLUMNAS_NOMBRE = ['nombre', 'materia', 'nombre de la materia'];
const CONTROL = /[\u0000-\u001f\u007f]/;

interface MateriaCsv { fila: number; nombre: string; semestre: number }
interface ErrorFila { fila: number; mensaje: string }

@Injectable()
export class ReticulaService {
  constructor(
    private readonly db: DatabaseService,
    private readonly perfiles: PerfilesService,
    private readonly audit: AuditService,
  ) {}

  /** Jefe: siempre su carrera. Admin: la que indique (obligatoria al escribir). */
  private async carreraDe(user: AuthUser, solicitada?: string): Promise<string> {
    const alcance = await this.perfiles.carreraAlcance(user);
    if (alcance) return alcance;
    if (!solicitada) throw new BadRequestException('Indica la carrera');
    const { rows } = await this.db.query(`SELECT 1 FROM carreras WHERE nombre = $1`, [solicitada]);
    if (!rows.length) throw new BadRequestException('La carrera no existe en el catálogo');
    return solicitada;
  }

  async listar(q: ListReticulaQuery, user: AuthUser) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const carrera = alcance ?? q.carrera ?? null;
    const { rows } = await this.db.query(
      `SELECT m.id, m.carrera, m.nombre, m.semestre,
              (SELECT COUNT(*)::int FROM grupos g WHERE g.materia_id = m.id) AS grupos
         FROM materias m
        WHERE ($1::text IS NULL OR m.carrera = $1)
     ORDER BY m.carrera, m.semestre, m.nombre`,
      [carrera],
    );
    return rows;
  }

  // ---------------------------------------------------------------- CSV
  private validarCsv(csv: string) {
    const { encabezados, filas } = parseCsv(csv);
    if (!encabezados.length) throw new BadRequestException('El archivo está vacío');

    const iNombre = encabezados.findIndex((h) => COLUMNAS_NOMBRE.includes(h));
    const iSemestre = encabezados.indexOf('semestre');
    if (iNombre < 0 || iSemestre < 0) {
      throw new BadRequestException('El archivo debe tener una primera fila con las columnas: nombre, semestre');
    }
    if (!filas.length) throw new BadRequestException('El archivo no tiene materias');
    if (filas.length > MAX_FILAS) {
      throw new BadRequestException(`El archivo tiene ${filas.length} filas; el máximo es ${MAX_FILAS}`);
    }

    const validas: MateriaCsv[] = [];
    const errores: ErrorFila[] = [];
    const vistas = new Map<string, number>(); // nombre normalizado -> fila

    for (const { fila, celdas } of filas) {
      const nombre = (celdas[iNombre] ?? '').replace(/\s+/g, ' ').trim();
      const semTxt = (celdas[iSemestre] ?? '').trim();
      const problemas: string[] = [];

      if (nombre.length < 2 || nombre.length > 150) problemas.push('el nombre debe tener entre 2 y 150 caracteres');
      else if (CONTROL.test(nombre)) problemas.push('el nombre tiene caracteres no permitidos');
      if (!/^\d{1,2}$/.test(semTxt) || Number(semTxt) < 1 || Number(semTxt) > 12) {
        problemas.push('el semestre debe ser un número del 1 al 12');
      }

      const clave = normalizarTexto(nombre);
      if (!problemas.length && vistas.has(clave)) {
        problemas.push(`materia repetida (ya aparece en la fila ${vistas.get(clave)})`);
      }

      if (problemas.length) {
        errores.push({ fila, mensaje: problemas.join('; ') });
      } else {
        vistas.set(clave, fila);
        validas.push({ fila, nombre, semestre: Number(semTxt) });
      }
    }
    return { total: filas.length, validas, errores };
  }

  async importar(dto: ImportarReticulaDto, user: AuthUser, ip?: string) {
    const carrera = await this.carreraDe(user, dto.carrera);
    const { total, validas, errores } = this.validarCsv(dto.csv);

    const existentes = await this.db.query<{ nombre: string }>(
      `SELECT nombre FROM materias WHERE carrera = $1`,
      [carrera],
    );
    const ya = new Set(existentes.rows.map((r) => normalizarTexto(r.nombre)));
    const actualizadas = validas.filter((v) => ya.has(normalizarTexto(v.nombre))).length;
    const resumen = { carrera, total, validas: validas.length, nuevas: validas.length - actualizadas, actualizadas };

    if (dto.simular) {
      return {
        simulacion: true,
        ...resumen,
        errores: errores.slice(0, 100),
        totalErrores: errores.length,
        vista: validas.slice(0, 15),
      };
    }

    if (errores.length) {
      throw new BadRequestException({
        statusCode: 400,
        message: `El archivo tiene ${errores.length} fila(s) con errores. Corrígelas y vuelve a subirlo.`,
        errores: errores.slice(0, 100),
      });
    }

    await this.db
      .transaction(
        async (c) => {
          await c.query(
            `INSERT INTO materias (carrera, nombre, semestre)
             SELECT $1, t.n, t.s FROM unnest($2::text[], $3::int[]) AS t(n, s)
             ON CONFLICT (carrera, LOWER(nombre))
             DO UPDATE SET semestre = EXCLUDED.semestre WHERE materias.semestre <> EXCLUDED.semestre`,
            [carrera, validas.map((v) => v.nombre), validas.map((v) => v.semestre)],
          );
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      'RETICULA_IMPORTADA',
      resumen,
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'reticula' },
    );
    return { simulacion: false, ...resumen };
  }

  // ------------------------------------------------------- CRUD manual
  async crear(dto: CreateMateriaDto, user: AuthUser, ip?: string) {
    const carrera = await this.carreraDe(user, dto.carrera);
    const nombre = dto.nombre.replace(/\s+/g, ' ').trim();
    if (CONTROL.test(nombre)) throw new BadRequestException('El nombre tiene caracteres no permitidos');

    return this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `INSERT INTO materias (carrera, nombre, semestre) VALUES ($1,$2,$3) RETURNING *`,
            [carrera, nombre, dto.semestre],
          );
          return r.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505') throw new ConflictException('Esa materia ya existe en la carrera');
        return mapDbError(e);
      });
  }

  private async materiaEnAlcance(id: number, user: AuthUser) {
    const alcance = await this.perfiles.carreraAlcance(user);
    const { rows } = await this.db.query(`SELECT id, carrera FROM materias WHERE id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Materia no encontrada');
    if (alcance && rows[0].carrera !== alcance) {
      throw new ForbiddenException('Esta materia pertenece a otra carrera');
    }
    return rows[0] as { id: number; carrera: string };
  }

  async actualizar(id: number, dto: UpdateMateriaDto, user: AuthUser, ip?: string) {
    await this.materiaEnAlcance(id, user);
    const nombre = dto.nombre?.replace(/\s+/g, ' ').trim();
    if (nombre && CONTROL.test(nombre)) throw new BadRequestException('El nombre tiene caracteres no permitidos');
    if (nombre === undefined && dto.semestre === undefined) {
      throw new BadRequestException('No hay campos para actualizar');
    }

    return this.db
      .transaction(
        async (c) => {
          // Si cambia el nombre, los grupos ya creados conservan el texto en sync
          const r = await c.query(
            `UPDATE materias SET nombre = COALESCE($2, nombre), semestre = COALESCE($3, semestre)
              WHERE id = $1 RETURNING *`,
            [id, nombre ?? null, dto.semestre ?? null],
          );
          if (nombre) await c.query(`UPDATE grupos SET materia = $2 WHERE materia_id = $1`, [id, nombre]);
          return r.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505') throw new ConflictException('Ya existe una materia con ese nombre en la carrera');
        return mapDbError(e);
      });
  }

  async eliminar(id: number, user: AuthUser, ip?: string) {
    await this.materiaEnAlcance(id, user);
    const n = await this.db.query(`SELECT COUNT(*)::int AS n FROM grupos WHERE materia_id = $1`, [id]);
    if (n.rows[0].n > 0) {
      throw new ConflictException(
        `No se puede eliminar: ${n.rows[0].n} grupo(s) usan esta materia. Cierra o edita esos grupos primero.`,
      );
    }
    await this.db
      .transaction(async (c) => c.query(`DELETE FROM materias WHERE id = $1`, [id]), { userId: user.userId, ip })
      .catch(mapDbError);
    return { message: 'Materia eliminada' };
  }
}