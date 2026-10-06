import {
  Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseIntPipe, Patch, Post,
} from '@nestjs/common';
import { ProfesoresService } from './profesores.service';
import { CreateProfesorDto, UpdateProfesorDto } from './dto/profesores.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('profesores')
@Permisos('profesores:gestionar')
export class ProfesoresController {
  constructor(private readonly service: ProfesoresService) {}

  @Get()
  listar() {
    return this.service.listar();
  }

  @Post()
  alta(@Body() dto: CreateProfesorDto, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.alta(dto, user, ip);
  }

  @Patch(':id')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProfesorDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.actualizar(id, dto, user, ip);
  }

  @Delete(':id') @HttpCode(200)
  baja(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.baja(id, user, ip);
  }

  @Post(':id/reactivar') @HttpCode(200)
  reactivar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.reactivar(id, user, ip);
  }
}