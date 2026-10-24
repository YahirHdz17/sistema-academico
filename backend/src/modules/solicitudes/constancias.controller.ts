import { Controller, Get, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators';
import { DatabaseService } from '../../database/database.service';

/** Verificación pública del folio (lo abre el QR de la constancia) */
@Controller('constancias')
export class ConstanciasController {
  constructor(private readonly db: DatabaseService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('verificar/:folio')
  async verificar(@Param('folio') folio: string) {
    if (!/^\d{10,30}$/.test(folio)) return { valida: false };
    const { rows } = await this.db.query(
      `SELECT d.created_at, e.carrera, e.matricula
         FROM documentos d JOIN estudiantes e ON e.id = d.estudiante_id
        WHERE d.folio = $1`,
      [folio],
    );
    if (!rows[0]) return { valida: false };
    return {
      valida: true,
      emitida: rows[0].created_at,
      carrera: rows[0].carrera,
      matricula: `****${String(rows[0].matricula).slice(-3)}`,
    };
  }
}