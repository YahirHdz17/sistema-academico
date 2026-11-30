import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { PeriodosService } from './periodos.service';
import { AbrirPeriodoDto } from './dto/periodos.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('periodos')
export class PeriodosController {
  constructor(private readonly service: PeriodosService) {}

  /** Cualquier usuario autenticado (el jefe lo ve en Grupos) */
  @Get('activo')
  async activo() {
    return { activo: await this.service.activo() };
  }

  @Get() @Permisos('operaciones:condicionadas')
  listar() {
    return this.service.listar();
  }

    @Get('siguiente') @Permisos('operaciones:condicionadas')
  async siguiente() {
    return { siguiente: await this.service.siguiente() };
  }

  @Post('abrir') @HttpCode(200) @Permisos('operaciones:condicionadas')
  abrir(@Body() dto: AbrirPeriodoDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.abrir(dto.tipo, dto.anio, user, ip);
  }
}