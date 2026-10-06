import { Body, Controller, Get, Ip, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { CalificacionesService } from './calificaciones.service';
import { UpdateCalificacionDto } from './dto/update-calificacion.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('calificaciones')
export class CalificacionesController {
  constructor(private readonly service: CalificacionesService) {}

  /** Kárdex del estudiante autenticado */
  @Get('mias')
  @Permisos('calificaciones:ver_propias')
  mias(@CurrentUser() user: AuthUser) {
    return this.service.mias(user);
  }

  @Patch(':id')
  @Permisos('calificaciones:editar', 'calificaciones:editar_todas')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCalificacionDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }
}