import { Module } from '@nestjs/common';
import { EstudiantesController } from './estudiantes.contoller';
import { EstudiantesService } from './estudiantes.service';

@Module({ controllers: [EstudiantesController], providers: [EstudiantesService] })
export class EstudiantesModule {}