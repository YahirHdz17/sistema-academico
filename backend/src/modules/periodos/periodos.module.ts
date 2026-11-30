import { Global, Module } from '@nestjs/common';
import { PeriodosController } from './periodos.controller';
import { PeriodosService } from './periodos.service';

@Global()
@Module({ controllers: [PeriodosController], providers: [PeriodosService], exports: [PeriodosService] })
export class PeriodosModule {}