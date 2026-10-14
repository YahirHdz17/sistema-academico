import {
  Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UsuariosService } from './usuarios.service';
import {
  ConvertirProfesorDto, CreateUsuarioDto, ImportarUsuariosDto, ListUsuariosQuery, UpdateUsuarioDto,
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

  /** Alta masiva (CSV). Admin: cualquier rol. Jefe de carrera: solo estudiantes de su carrera. */
  @Post('importar') @HttpCode(200) @Permisos('usuarios:importar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  importar(@Body() dto: ImportarUsuariosDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.importar(dto, user, ip);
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
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUsuarioDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }

  /** Único cambio de rol permitido: Jefe de Carrera -> Profesor */
  @Post(':id/convertir-profesor') @HttpCode(200) @Permisos('usuarios:gestionar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  convertir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertirProfesorDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.convertirJefeEnProfesor(id, dto, user, ip);
  }
}