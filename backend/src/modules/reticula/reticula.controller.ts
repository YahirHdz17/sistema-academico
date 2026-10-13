import {
  Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseIntPipe, Patch, Post, Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ReticulaService } from './reticula.service';
import {
  CreateMateriaDto, ImportarReticulaDto, ListReticulaQuery, UpdateMateriaDto,
} from './dto/reticula.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('reticula')
export class ReticulaController {
  constructor(private readonly service: ReticulaService) {}

  /** La necesitan la pantalla de Retícula y el formulario de Grupos */
  @Get() @Permisos('reticula:gestionar', 'grupos:gestionar')
  listar(@Query() q: ListReticulaQuery, @CurrentUser() user: AuthUser) {
    return this.service.listar(q, user);
  }

  @Post('importar') @HttpCode(200) @Permisos('reticula:gestionar')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  importar(@Body() dto: ImportarReticulaDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.importar(dto, user, ip);
  }

  @Post() @Permisos('reticula:gestionar')
  crear(@Body() dto: CreateMateriaDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.crear(dto, user, ip);
  }

  @Patch(':id') @Permisos('reticula:gestionar')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMateriaDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }

  @Delete(':id') @HttpCode(200) @Permisos('reticula:gestionar')
  eliminar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.eliminar(id, user, ip);
  }
}