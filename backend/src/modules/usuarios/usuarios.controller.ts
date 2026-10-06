import {
  Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe,
  Patch, Post, Put, Query,
} from '@nestjs/common';
import { UsuariosService } from './usuarios.service';
import {
  AsignarRolesDto, CreateUsuarioDto, ListUsuariosQuery, UpdateUsuarioDto,
} from './dto/usuarios.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly service: UsuariosService) {}

  @Get() @Permisos('usuarios:gestionar')
  listar(@Query() q: ListUsuariosQuery) {
    return this.service.listar(q);
  }

  @Get(':id') @Permisos('usuarios:gestionar')
  obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.obtener(id);
  }

  @Post() @Permisos('usuarios:gestionar')
  crear(@Body() dto: CreateUsuarioDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.crear(dto, user, ip);
  }

  @Patch(':id') @Permisos('usuarios:gestionar')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUsuarioDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }

  /** Baja lógica: desactiva al usuario y revoca su sesión (no borra historial) */
  @Delete(':id') @HttpCode(200) @Permisos('usuarios:gestionar')
  desactivar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.actualizar(id, { activo: false }, user, ip);
  }

  @Put(':id/roles') @Permisos('roles:asignar')
  asignarRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AsignarRolesDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.asignarRoles(id, dto.roles, user, ip);
  }
}