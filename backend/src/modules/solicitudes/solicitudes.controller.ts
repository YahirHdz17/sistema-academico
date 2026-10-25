import {
  Body, Controller, Get, HttpCode, Ip, Param, ParseIntPipe, Patch, Post, Query,
} from '@nestjs/common';
import { SolicitudesService } from './solicitudes.service';
import { CreateSolicitudDto, ListSolicitudesQuery, ResolverSolicitudDto } from './dto/solicitudes.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('solicitudes')
export class SolicitudesController {
  constructor(private readonly service: SolicitudesService) {}

  @Post() @Permisos('solicitudes:crear')
  crear(@Body() dto: CreateSolicitudDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.crear(dto, user, ip);
  }

  @Get('mias') @Permisos('solicitudes:ver_propias')
  mias(@CurrentUser() user: AuthUser) {
    return this.service.mias(user);
  }

  @Patch(':id/cancelar') @HttpCode(200) @Permisos('solicitudes:crear')
  cancelar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.cancelar(id, user, ip);
  }

  @Get() @Permisos('solicitudes:gestionar')
  listar(@Query() q: ListSolicitudesQuery, @CurrentUser() user: AuthUser) {
    return this.service.listar(q, user);
  }
  
    /** Bandeja del profesor */
  @Get('revision') @Permisos('solicitudes:revisar')
  revisiones(@Query() q: ListSolicitudesQuery, @CurrentUser() user: AuthUser) {
    return this.service.listarRevisiones(q, user);
  }

  @Patch(':id/resolver-revision') @Permisos('solicitudes:revisar')
  resolverRevision(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolverSolicitudDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.resolverRevision(id, dto, user, ip);
  }

  @Patch(':id/resolver') @Permisos('solicitudes:gestionar')
  resolver(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolverSolicitudDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.resolver(id, dto, user, ip);
  }
}