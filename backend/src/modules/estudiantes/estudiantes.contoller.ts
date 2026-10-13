import { Body, Controller, Get, Ip, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import {
  EstudiantesService, ListEstudiantesQuery, UpdateEstudianteDto,
} from './estudiantes.service';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { Throttle } from '@nestjs/throttler';

@Controller('estudiantes')
export class EstudiantesController {
  constructor(private readonly service: EstudiantesService) {}

  @Get('mi-resumen') @Permisos('calificaciones:ver_propias')
  miResumen(@CurrentUser() user: AuthUser) {
    return this.service.miResumen(user);
  }

  /** Jefe de carrera (para asignar a grupos) y Admin */
    @Get() @Permisos('grupos:asignar_alumnos', 'usuarios:gestionar')
  listar(@Query() q: ListEstudiantesQuery, @CurrentUser() user: AuthUser) {
    return this.service.listar(q, user);
  }

  @Patch(':id') @Permisos('usuarios:gestionar')
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEstudianteDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }
}