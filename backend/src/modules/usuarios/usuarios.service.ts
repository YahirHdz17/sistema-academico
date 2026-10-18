import {
  BadRequestException, ConflictException, Injectable,Logger, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { mapDbError } from '../../common/utils/db-errors';
import { buildSet, Where } from '../../common/utils/sql';
import { paginar } from '../../common/dto/pagination.dto';
import { MailService } from '../auth/mail.service';
import { AuditService, normalizarIp } from '../audit/audit.service';
import { exigirConfirmacion } from '../../common/utils/confirmacion';
import { normalizarTexto, parseCsv } from '../../common/utils/csv';
import { ROLES_SISTEMA } from '../../common/constants';
import { limpiarCorreo, REGEX_GMAIL } from '../../common/validators/campos';
import { PerfilesService } from '../perfiles/perfiles.service';
import {
  ConvertirProfesorDto, CreateUsuarioDto, ImportarUsuariosDto, ListUsuariosQuery, UpdateUsuarioDto,
} from './dto/usuarios.dto';


/** Cada alta hace bcrypt + envío de correo; con más filas la petición tardaría demasiado */
const MAX_FILAS_USUARIOS = 100;

const MAP_UPDATE = {
  nombre: 'nombre',
  apellidoPaterno: 'apellido_paterno',
  apellidoMaterno: 'apellido_materno',
  telefono: 'telefono',
  activo: 'activo',
};

@Injectable()
export class UsuariosService {
  private readonly logger = new Logger(UsuariosService.name)
  constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly perfiles: PerfilesService,
  ) {}

  async listar(q: ListUsuariosQuery) {
    const w = new Where();
    if (q.search) {
      w.add(`(u.email ILIKE ? OR (u.nombre || ' ' || u.apellido_paterno) ILIKE ?)`, `%${q.search}%`);
    }
    if (q.rol) {
      w.add(
        `EXISTS (SELECT 1 FROM roles_usuarios x JOIN roles y ON y.id = x.rol_id
                  WHERE x.usuario_id = u.id AND y.codigo = ?)`,
        q.rol,
      );
    }
    if (q.carrera) w.add(`COALESCE(e.carrera, j.carrera) = ?`, q.carrera);
    if (q.departamento) w.add(`p.departamento = ?`, q.departamento);
    if (q.semestre) w.add(`e.semestre = ?`, q.semestre);
    if (q.estado === 'activo') w.add(`u.activo = ?`, true);
    if (q.estado === 'inactivo') w.add(`u.activo = ?`, false);
    if (q.estado === 'bloqueado') {
      w.add(`(u.bloqueado_hasta IS NOT NULL AND u.bloqueado_hasta > ?::timestamptz)`, new Date().toISOString());
    }
    const { page, limit, offset } = paginar(q);

    const desde = `FROM usuarios u
       LEFT JOIN estudiantes e   ON e.usuario_id = u.id
       LEFT JOIN profesores p    ON p.usuario_id = u.id
       LEFT JOIN jefes_carrera j ON j.usuario_id = u.id`;

    const total = (
      await this.db.query(`SELECT COUNT(*)::int AS n ${desde} ${w.sql}`, w.params)
    ).rows[0].n;

    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.telefono,
              u.activo, u.ultimo_login, u.created_at,
              (u.bloqueado_hasta IS NOT NULL AND u.bloqueado_hasta > NOW()) AS bloqueado,
              COALESCE(array_agg(r.codigo ORDER BY r.codigo) FILTER (WHERE r.codigo IS NOT NULL), '{}') AS roles,
              j.carrera AS carrera_jefe,
              COALESCE(e.carrera, j.carrera) AS carrera,
              p.departamento,
              e.id AS estudiante_id, e.semestre, e.estatus AS estudiante_estatus,
              COALESCE(e.matricula, p.numero_empleado) AS numero,
              e.matricula AS numero_control, p.numero_empleado
         ${desde}
    LEFT JOIN roles_usuarios ru ON ru.usuario_id = u.id
    LEFT JOIN roles r           ON r.id = ru.rol_id
         ${w.sql}
     GROUP BY u.id, e.id, p.id, j.id
     ORDER BY u.created_at DESC
        LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
      [...w.params, limit, offset],
    );
    return { data: rows, total, page, limit };
  }

  async obtener(id: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.email, u.nombre, u.apellido_paterno, u.apellido_materno, u.telefono,
              u.activo, u.ultimo_login, u.created_at,
              COALESCE((SELECT array_agg(r.codigo ORDER BY r.codigo)
                          FROM roles_usuarios ru JOIN roles r ON r.id = ru.rol_id
                         WHERE ru.usuario_id = u.id), '{}') AS roles,
              (SELECT row_to_json(e) FROM estudiantes e WHERE e.usuario_id = u.id) AS estudiante,
              (SELECT row_to_json(p) FROM profesores p  WHERE p.usuario_id = u.id) AS profesor,
              (SELECT j.carrera FROM jefes_carrera j    WHERE j.usuario_id = u.id) AS carrera_jefe
         FROM usuarios u WHERE u.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Usuario no encontrado');
    return rows[0];
  }

  // ------------------------------------------------------------ helpers
  private async validarCatalogo(c: PoolClient, tabla: 'carreras' | 'departamentos', valor: string) {
    const { rows } = await c.query(`SELECT 1 FROM ${tabla} WHERE nombre = $1`, [valor]);
    if (!rows.length) {
      throw new BadRequestException(
        tabla === 'carreras' ? 'La carrera no existe en el catálogo' : 'El departamento no existe en el catálogo',
      );
    }
  }

  // -------------------------------------------------------------- crear
  async crear(
    dto: CreateUsuarioDto,
    user: AuthUser,
    ip?: string,
    opciones: { tolerarFalloCorreo?: boolean } = {},
  ) {
    const perfiles: Record<string, unknown> = {
      ESTUDIANTE: dto.estudiante,
      PROFESOR: dto.profesor,
      JEFE_CARRERA: dto.jefe,
    };
    for (const [rol, perfil] of Object.entries(perfiles)) {
      if (dto.rol === rol && !perfil) {
        throw new BadRequestException(`El rol ${rol} requiere sus datos de perfil`);
      }
      if (dto.rol !== rol && perfil) {
        throw new BadRequestException(`Los datos de perfil no corresponden al rol ${dto.rol}`);
      }
    }

    // Contraseña temporal: solo existe en memoria y en el correo
    const temporal = randomBytes(9).toString('base64url');
    const hash = await bcrypt.hash(temporal, 12);

    const resultado = await this.db
      .transaction(
        async (c) => {
          const { rows } = await c.query(
            `INSERT INTO usuarios
               (email, password_hash, nombre, apellido_paterno, apellido_materno, telefono, debe_cambiar_password)
             VALUES ($1,$2,$3,$4,$5,$6,TRUE) RETURNING id`,
            [dto.email, hash, dto.nombre.trim(), dto.apellidoPaterno.trim(),
             dto.apellidoMaterno?.trim() || null, dto.telefono],
          );
          const id = rows[0].id as string;

          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = $2`,
            [id, dto.rol],
          );

          const res: Record<string, unknown> = { id, email: dto.email };

          if (dto.estudiante) {
            await this.validarCatalogo(c, 'carreras', dto.estudiante.carrera);
            const r = await c.query(
              `INSERT INTO estudiantes (usuario_id, carrera, semestre)
               VALUES ($1,$2,$3) RETURNING matricula`,
              [id, dto.estudiante.carrera, dto.estudiante.semestre ?? 1],
            );
            res.matricula = r.rows[0].matricula;
          }

          if (dto.profesor) {
            await this.validarCatalogo(c, 'departamentos', dto.profesor.departamento);
            const r = await c.query(
              `INSERT INTO profesores (usuario_id, departamento, especialidad)
               VALUES ($1,$2,$3) RETURNING numero_empleado`,
              [id, dto.profesor.departamento, dto.profesor.especialidad?.trim() || null],
            );
            res.numeroEmpleado = r.rows[0].numero_empleado;
          }

          if (dto.jefe) {
            await this.validarCatalogo(c, 'carreras', dto.jefe.carrera);
            const ocupada = await c.query(`SELECT 1 FROM jefes_carrera WHERE carrera = $1`, [dto.jefe.carrera]);
            if (ocupada.rowCount) {
              throw new ConflictException('Esa carrera ya tiene un jefe de carrera asignado');
            }
            await c.query(`INSERT INTO jefes_carrera (usuario_id, carrera) VALUES ($1,$2)`, [id, dto.jefe.carrera]);
            res.carrera = dto.jefe.carrera;
          }

          // Si el correo no sale, se deshace todo (salvo en la carga masiva, donde se reporta aparte)
          try {
            await this.mail.enviarCredenciales(dto.email, dto.nombre.trim(), temporal, 'alta');
            res.correoEnviado = true;
          } catch(err: any) {
            this.logger.error(`Fallo al enviar correo a ${dto.email}: ${err?.code ?? ''} ${err?.message}`, err?.stack);
            if (!opciones.tolerarFalloCorreo) {
              throw new ServiceUnavailableException(
                'No se pudo enviar el correo con la contraseña temporal. El usuario NO fue creado.',
              );
            }
            res.correoEnviado = false;
          }
          return res;
        },
        { userId: user.userId, ip },
      )
      .catch((e) => {
        if (e?.code === '23505' && String(e.constraint ?? '').startsWith('jefes_carrera')) {
          throw new ConflictException('Esa carrera ya tiene un jefe de carrera asignado');
        }
        if (e?.code === '23505' && String(e.constraint ?? '').includes('email')) {
          throw new ConflictException('Ese correo ya está registrado');
        }
        return mapDbError(e);
      });

    await this.audit.registrar(
      'USUARIO_CREADO',
      { usuarioId: resultado.id, rol: dto.rol },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'usuarios' },
    );
    return resultado;
  }

  // --------------------------------------------------------- actualizar
  async actualizar(id: string, dto: UpdateUsuarioDto, user: AuthUser, ip?: string) {
    if (id === user.userId && dto.activo === false) {
      throw new BadRequestException('No puedes desactivarte a ti mismo');
    }
    // Desactivar es una acción condicionada: motivo + contraseña de quien la ejecuta
    const motivo =
      dto.activo === false
        ? await exigirConfirmacion(this.db, user, dto.motivo, dto.passwordConfirmacion)
        : undefined;

    const { sets, params } = buildSet(dto, MAP_UPDATE);
    if (dto.activo === false) sets.push('refresh_token_hash = NULL');
    if (!sets.length) throw new BadRequestException('No hay campos para actualizar');

    params.push(id);
    const res = await this.db
      .transaction(
        async (c) => {
          const r = await c.query(
            `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${params.length}
         RETURNING id, email, nombre, apellido_paterno, apellido_materno, telefono, activo`,
            params,
          );
          if (!r.rows[0]) throw new NotFoundException('Usuario no encontrado');
          return r.rows[0];
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      dto.activo === false ? 'USUARIO_DESACTIVADO' : 'USUARIO_ACTUALIZADO',
      { usuarioId: id, ...(motivo ? { motivo } : {}) },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'usuarios' },
    );
    return res;
  }

  // ------------------------------------------- jefe de carrera -> profesor
  async convertirJefeEnProfesor(id: string, dto: ConvertirProfesorDto, user: AuthUser, ip?: string) {
    const motivo = await exigirConfirmacion(this.db, user, dto.motivo, dto.passwordConfirmacion);
    const res = await this.db
      .transaction(
        async (c) => {
          const jefe = await c.query(
            `SELECT j.carrera, u.email
               FROM jefes_carrera j JOIN usuarios u ON u.id = j.usuario_id
              WHERE j.usuario_id = $1 FOR UPDATE OF j`,
            [id],
          );
          if (!jefe.rows[0]) {
            throw new BadRequestException('Solo un jefe de carrera puede convertirse en profesor');
          }
          await this.validarCatalogo(c, 'departamentos', dto.departamento);

          await c.query(`DELETE FROM jefes_carrera WHERE usuario_id = $1`, [id]);
          await c.query(`DELETE FROM roles_usuarios WHERE usuario_id = $1`, [id]);
          await c.query(
            `INSERT INTO roles_usuarios (usuario_id, rol_id)
             SELECT $1, id FROM roles WHERE codigo = 'PROFESOR'`,
            [id],
          );

          const p = await c.query(
            `INSERT INTO profesores (usuario_id, departamento, especialidad)
             VALUES ($1,$2,$3) RETURNING numero_empleado`,
            [id, dto.departamento, dto.especialidad.trim()],
          );

          // El correo se conserva; solo se cierra la sesión para renovar el rol
          await c.query(`UPDATE usuarios SET refresh_token_hash = NULL WHERE id = $1`, [id]);

          return {
            message: 'El jefe de carrera ahora es profesor',
            email: jefe.rows[0].email as string,
            numeroEmpleado: p.rows[0].numero_empleado,
            carreraLiberada: jefe.rows[0].carrera,
          };
        },
        { userId: user.userId, ip },
      )
      .catch(mapDbError);

    await this.audit.registrar(
      'JEFE_CONVERTIDO_PROFESOR',
      { usuarioId: id, carreraLiberada: res.carreraLiberada, motivo },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'usuarios' },
    );
    return res;
  }

  // ------------------------------------------------- alta masiva por CSV
  async importar(dto: ImportarUsuariosDto, user: AuthUser, ip?: string) {
    const alcance = await this.perfiles.carreraAlcance(user); // jefe: solo alumnos de su carrera
    const { encabezados, filas } = parseCsv(dto.csv);
    if (!encabezados.length) throw new BadRequestException('El archivo está vacío');
    if (!filas.length) throw new BadRequestException('El archivo no tiene usuarios');
    if (filas.length > MAX_FILAS_USUARIOS) {
      throw new BadRequestException(
        `El archivo tiene ${filas.length} filas; el máximo por carga es ${MAX_FILAS_USUARIOS}`,
      );
    }

    const idx = (...alias: string[]) => encabezados.findIndex((h) => alias.includes(h));
    const col = {
      nombre: idx('nombre', 'nombres'),
      paterno: idx('apellido_paterno', 'apellido paterno', 'paterno'),
      materno: idx('apellido_materno', 'apellido materno', 'materno'),
      correo: idx('correo', 'email', 'correo electronico'),
      telefono: idx('telefono'),
      rol: idx('rol'),
      carrera: idx('carrera'),
      semestre: idx('semestre'),
      departamento: idx('departamento'),
      especialidad: idx('especialidad'),
    };
    const faltan = (['nombre', 'paterno', 'correo', 'telefono'] as const).filter((k) => col[k] < 0);
    if (faltan.length || (!alcance && col.rol < 0)) {
      throw new BadRequestException(
        'Faltan columnas obligatorias. Usa la plantilla: nombre, apellido_paterno, apellido_materno, correo, telefono' +
          (alcance ? ', semestre' : ', rol, carrera, semestre, departamento, especialidad'),
      );
    }

    // Catálogos y correos existentes (una sola consulta cada uno)
    const carrerasOk = new Set((await this.db.query(`SELECT nombre FROM carreras`)).rows.map((r) => r.nombre as string));
    const deptosOk = new Set((await this.db.query(`SELECT nombre FROM departamentos`)).rows.map((r) => r.nombre as string));
    const jefesOcupados = new Set(
      (await this.db.query(`SELECT carrera FROM jefes_carrera`)).rows.map((r) => r.carrera as string),
    );
    const correos = filas.map((f) => String(limpiarCorreo({ value: f.celdas[col.correo] ?? '' })));
    const yaRegistrados = new Set(
      (await this.db.query(`SELECT LOWER(email) AS e FROM usuarios WHERE LOWER(email) = ANY($1::text[])`, [correos]))
        .rows.map((r) => r.e as string),
    );

    const validos: { fila: number; dto: CreateUsuarioDto }[] = [];
    const errores: { fila: number; correo: string; mensaje: string }[] = [];
    const correosVistos = new Map<string, number>();
    const jefesVistos = new Set<string>();
    const INICIO_PELIGROSO = /^[=+\-@\t]/; // evita inyección de fórmulas si algún día se exporta a Excel

    filas.forEach(({ fila, celdas }, i) => {
      const dato = (k: number) => (k >= 0 ? (celdas[k] ?? '').replace(/\s+/g, ' ').trim() : '');
      const email = correos[i];
      const p: string[] = [];

      const nombre = dato(col.nombre);
      const paterno = dato(col.paterno);
      const materno = dato(col.materno);
      const telefono = dato(col.telefono);
      const especialidad = dato(col.especialidad);

      if (!nombre || nombre.length > 100) p.push('nombre obligatorio (máx. 100 caracteres)');
      if (!paterno || paterno.length > 100) p.push('apellido paterno obligatorio (máx. 100 caracteres)');
      if (materno.length > 100) p.push('apellido materno demasiado largo');
      for (const [etiqueta, v] of [['nombre', nombre], ['apellido paterno', paterno], ['apellido materno', materno], ['especialidad', especialidad]]) {
        if (v && INICIO_PELIGROSO.test(v)) p.push(`${etiqueta} no puede empezar con = + - @`);
      }
      if (!REGEX_GMAIL.test(email) || email.length > 150) p.push('el correo debe ser @gmail.com (sin "+")');
      else if (yaRegistrados.has(email)) p.push('el correo ya está registrado');
      else if (correosVistos.has(email)) p.push(`correo repetido (ya aparece en la fila ${correosVistos.get(email)})`);
      if (!/^\d{10}$/.test(telefono)) p.push('el teléfono debe tener exactamente 10 dígitos');

      // Rol: el jefe solo puede importar estudiantes
      let rol = alcance ? 'ESTUDIANTE' : dato(col.rol).toUpperCase().replace(/\s+(DE\s+)?/g, '_');
      if (alcance && col.rol >= 0 && dato(col.rol) && !/^estudiante$/i.test(dato(col.rol))) {
        p.push('como jefe de carrera solo puedes importar estudiantes');
      }
      if (!ROLES_SISTEMA.includes(rol)) {
        p.push('rol inválido (ESTUDIANTE, PROFESOR, JEFE_CARRERA o ADMIN)');
        rol = '';
      }

      const dtoFila: Partial<CreateUsuarioDto> = {
        email, nombre, apellidoPaterno: paterno, apellidoMaterno: materno || undefined, telefono, rol,
      };

      if (rol === 'ESTUDIANTE') {
        const carrera = alcance ?? dato(col.carrera); // el jefe: se ignora la columna carrera
        const semTxt = dato(col.semestre) || '1';
        if (!carrerasOk.has(carrera)) p.push('la carrera no existe en el catálogo');
        if (!/^\d{1,2}$/.test(semTxt) || Number(semTxt) < 1 || Number(semTxt) > 12) p.push('semestre del 1 al 12');
        dtoFila.estudiante = { carrera, semestre: Number(semTxt) };
      } else if (rol === 'PROFESOR') {
        const depto = dato(col.departamento);
        if (!deptosOk.has(depto)) p.push('el departamento no existe en el catálogo');
        if (especialidad.length > 100) p.push('especialidad demasiado larga');
        dtoFila.profesor = { departamento: depto, especialidad: especialidad || undefined };
      } else if (rol === 'JEFE_CARRERA') {
        const carrera = dato(col.carrera);
        if (!carrerasOk.has(carrera)) p.push('la carrera no existe en el catálogo');
        else if (jefesOcupados.has(carrera) || jefesVistos.has(carrera)) p.push('esa carrera ya tiene jefe');
        else jefesVistos.add(carrera);
        dtoFila.jefe = { carrera };
      }

      if (p.length) {
        errores.push({ fila, correo: email, mensaje: p.join('; ') });
      } else {
        correosVistos.set(email, fila);
        validos.push({ fila, dto: dtoFila as CreateUsuarioDto });
      }
    });

    const resumen = { total: filas.length, validas: validos.length, conErrores: errores.length };
    if (dto.simular) {
      return {
        simulacion: true,
        ...resumen,
        errores: errores.slice(0, 100),
        vista: validos.slice(0, 15).map((v) => ({
          fila: v.fila, correo: v.dto.email, rol: v.dto.rol,
          nombre: `${v.dto.nombre} ${v.dto.apellidoPaterno}`,
          carrera: v.dto.estudiante?.carrera ?? v.dto.jefe?.carrera ?? v.dto.profesor?.departamento ?? '',
        })),
      };
    }

    // Se crean uno por uno: cada fila es su propia transacción y manda su contraseña temporal
    const resultados: { fila: number; correo: string; estado: 'creado' | 'creado_sin_correo' | 'error'; mensaje?: string }[] = [
      ...errores.map((e) => ({ fila: e.fila, correo: e.correo, estado: 'error' as const, mensaje: e.mensaje })),
    ];
    for (const v of validos) {
      try {
        const r = await this.crear(v.dto, user, ip, { tolerarFalloCorreo: true });
        resultados.push({
          fila: v.fila, correo: v.dto.email,
          estado: r.correoEnviado ? 'creado' : 'creado_sin_correo',
          mensaje: r.correoEnviado ? undefined : 'Creado, pero no se pudo enviar el correo: el usuario debe usar "Olvidé mi contraseña"',
        });
      } catch (e: any) {
        const msg = e?.response?.message ?? e?.message ?? 'Error al crear';
        resultados.push({ fila: v.fila, correo: v.dto.email, estado: 'error', mensaje: Array.isArray(msg) ? msg.join('. ') : String(msg) });
      }
    }
    resultados.sort((a, b) => a.fila - b.fila);

    const creados = resultados.filter((r) => r.estado !== 'error').length;
    await this.audit.registrar(
      'USUARIOS_IMPORTADOS',
      { total: filas.length, creados, errores: resultados.length - creados },
      { usuarioId: user.userId, email: user.email, ip: normalizarIp(ip), modulo: 'usuarios' },
    );
    return {
      simulacion: false,
      total: filas.length,
      creados,
      sinCorreo: resultados.filter((r) => r.estado === 'creado_sin_correo').length,
      errores: resultados.length - creados,
      resultados: resultados.filter((r) => r.estado !== 'creado').slice(0, 200),
    };
  }
}