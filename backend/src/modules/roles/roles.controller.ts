import { ArrayUnique, IsArray, IsString } from 'class-validator';
import { Body, Controller, Get, Ip, Param, ParseIntPipe, Put } from '@nestjs/common';
import { RolesService } from './roles.service';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

class ActualizarPermisosDto {
  @IsArray() @ArrayUnique() @IsString({ each: true })
  permisos: string[];
}

@Controller('roles')
@Permisos('roles:asignar')
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get()
  listar() {
    return this.service.listar();
  }

  @Get('permisos')
  permisos() {
    return this.service.permisos();
  }

  @Put(':id/permisos')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarPermisosDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizarPermisos(id, dto.permisos, user, ip);
  }
}