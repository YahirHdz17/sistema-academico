import {
  Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseIntPipe, Patch, Post,
  Query, Res, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { DocumentosService } from './documentos.service';
import { ListDocumentosQuery, RevisionDocumentoDto, SubirDocumentoDto } from './dto/documentos.dto';
import { CurrentUser, Permisos } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('documentos')
export class DocumentosController {
  constructor(private readonly service: DocumentosService) {}

  // Los guards globales (JWT + RBAC) corren ANTES que Multer: no se aceptan archivos sin autenticar
  @Post() @Permisos('documentos:subir')
  @UseInterceptors(FileInterceptor('archivo'))
  subir(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: SubirDocumentoDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.subir(file, dto, user, ip);
  }

  @Get('mios') @Permisos('documentos:ver_propios')
  mios(@CurrentUser() user: AuthUser) {
    return this.service.mios(user);
  }

  @Get() @Permisos('documentos:revisar')
  listar(@Query() q: ListDocumentosQuery) {
    return this.service.listar(q);
  }

  @Get(':id/descargar') @Permisos('documentos:ver_propios', 'documentos:revisar')
  async descargar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { doc, stream } = await this.service.archivo(id, user);
    res.set({
      'Content-Type': doc.mime_type,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(doc.nombre_original)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stream);
  }

  @Patch(':id/revision') @Permisos('documentos:revisar')
  revisar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RevisionDocumentoDto,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    return this.service.revisar(id, dto, user, ip);
  }

  @Delete(':id') @HttpCode(200) @Permisos('documentos:subir')
  eliminar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser, @Ip() ip: string) {
    return this.service.eliminar(id, user, ip);
  }
}