import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Controller('catalogos')
export class CatalogosController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async obtener() {
    const carreras = await this.db.query(
      `SELECT c.nombre,
              EXISTS (SELECT 1 FROM jefes_carrera j WHERE j.carrera = c.nombre) AS tiene_jefe
         FROM carreras c ORDER BY c.id`,
    );
    const departamentos = await this.db.query(`SELECT nombre FROM departamentos ORDER BY id`);
    return {
      carreras: carreras.rows,
      departamentos: departamentos.rows.map((d) => d.nombre as string),
    };
  }
}