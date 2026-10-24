import { Module } from '@nestjs/common';
import { ConstanciasController } from './constancias.controller';
import { SolicitudesController } from './solicitudes.controller';
import { SolicitudesService } from './solicitudes.service';

@Module({
  controllers: [SolicitudesController, ConstanciasController],
  providers: [SolicitudesService],
})
export class SolicitudesModule {}