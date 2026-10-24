import { Controller, Get, HttpCode, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { NotificacionesService } from './notificaciones.service';
import { CurrentUser } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

// Cualquier usuario autenticado; solo ve las suyas
@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly service: NotificacionesService) {}

  @Get()
  mias(@CurrentUser() user: AuthUser) {
    return this.service.mias(user);
  }

  @Patch('leer-todas') @HttpCode(200)
  leerTodas(@CurrentUser() user: AuthUser) {
    return this.service.leerTodas(user);
  }

  @Patch(':id/leer') @HttpCode(200)
  leer(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.leer(id, user);
  }
}