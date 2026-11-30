import { Throttle } from '@nestjs/throttler';
import { OperacionesService } from './operaciones.service';
import {
  CerrarPeriodoDto, LimpiarCalificacionDto, ReiniciarPasswordDto,
} from './dto/operaciones.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';
import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { PeriodosService } from '../periodos/periodos.service';

@Controller('admin/operaciones')
@Permisos('operaciones:condicionadas')
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class OperacionesController {
  constructor(private readonly service: OperacionesService, private readonly periodos: PeriodosService,) {}

  @Get('cierre-vista-previa')
  vistaPreviaCierre(){
    return this.periodos.vistaPrevia();
  }

  @Post('cerrar-periodo') @HttpCode(200)
  cerrarPeriodo(@Body() dto: CerrarPeriodoDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.periodos.cerrar(dto, user, ip);
  }

  @Post('limpiar-calificacion') @HttpCode(200)
  limpiarCalificacion(@Body() dto: LimpiarCalificacionDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.limpiarCalificacion(dto, user, ip);
  }

  @Get('cuentas-bloqueadas')
  cuentasBloqueadas() {
    return this.service.cuentasBloqueadas();
  }

  @Post('desbloquear') @HttpCode(200)
  desbloquear(@Body() dto: ReiniciarPasswordDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.desbloquear(dto, user, ip);
  }
  
  @Post('reiniciar-password') @HttpCode(200)
  reiniciarPassword(@Body() dto: ReiniciarPasswordDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.reiniciarPassword(dto, user, ip);
  }
}