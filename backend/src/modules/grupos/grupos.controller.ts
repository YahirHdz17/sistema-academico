import {
  Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseIntPipe, Patch, Post, Query,
} from '@nestjs/common';
import { GruposService } from './grupos.service';
import {
  AsignarAlumnoDto, CreateGrupoDto, ListGruposQuery, UpdateGrupoDto,
} from './dto/grupos.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('grupos')
export class GruposController {
  constructor(private readonly service: GruposService) {}

    @Get() @Permisos('grupos:gestionar')
  listar(@Query() q: ListGruposQuery, @CurrentUser() user: AuthUser) {
    return this.service.listar(q, user);
  }

  @Get('mis-grupos') @Permisos('grupos:ver_asignados')
  misGrupos(@CurrentUser() user: AuthUser) {
    return this.service.misGrupos(user);
  }

  @Post() @Permisos('grupos:gestionar')
  crear(@Body() dto: CreateGrupoDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.crear(dto, user, ip);
  }

  @Patch(':id') @Permisos('grupos:gestionar')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGrupoDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }

  @Get(':id/alumnos') @Permisos('grupos:ver_asignados', 'grupos:gestionar')
  alumnos(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.alumnos(id, user);
  }

  @Post(':id/alumnos') @Permisos('grupos:asignar_alumnos')
  asignarAlumno(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AsignarAlumnoDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.asignarAlumno(id, dto.estudianteId, user, ip);
  }

  @Delete(':id/alumnos/:estudianteId') @HttpCode(200) @Permisos('grupos:asignar_alumnos')
  quitarAlumno(
    @Param('id', ParseIntPipe) id: number,
    @Param('estudianteId', ParseIntPipe) estudianteId: number,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.quitarAlumno(id, estudianteId, user, ip);
  }
}