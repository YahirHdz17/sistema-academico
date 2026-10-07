import {
  Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { UsuariosService } from './usuarios.service';
import {
  ConvertirProfesorDto, CreateUsuarioDto, ListUsuariosQuery, UpdateUsuarioDto,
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

  /** Baja lógica: desactiva al usuario y revoca su sesión */
  @Delete(':id') @HttpCode(200) @Permisos('usuarios:gestionar')
  desactivar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.actualizar(id, { activo: false }, user, ip);
  }

  /** Único cambio de rol permitido: Jefe de Carrera -> Profesor */
  @Post(':id/convertir-profesor') @HttpCode(200) @Permisos('usuarios:gestionar')
  convertir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertirProfesorDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.convertirJefeEnProfesor(id, dto, user, ip);
  }
}