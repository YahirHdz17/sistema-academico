import { Module } from '@nestjs/common';
import { ReticulaController } from './reticula.controller';
import { ReticulaService } from './reticula.service';

@Module({ controllers: [ReticulaController], providers: [ReticulaService] })
export class ReticulaModule {}