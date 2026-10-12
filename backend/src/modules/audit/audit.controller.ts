import { Controller, Get, Query } from '@nestjs/common';
import { AuditQuery, AuditService, EventosQuery } from './audit.service';
import { Permisos } from '../../common/decorators';

@Controller('audit')
@Permisos('audit:ver')
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get()
  listar(@Query() q: AuditQuery) { return this.service.listar(q); }

  @Get('tablas')
  tablas() { return this.service.tablas(); }

  @Get('eventos')
  eventos(@Query() q: EventosQuery) { return this.service.eventos(q); }

  @Get('catalogo')
  catalogo() { return this.service.catalogoEventos(); }
}