import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { TIPOS_DOCUMENTO } from '../../../common/constants';

export class SubirDocumentoDto {
  @IsIn(TIPOS_DOCUMENTO) tipo: string;
}

export class RevisionDocumentoDto {
  @IsIn(['APROBADO', 'RECHAZADO']) estatus: string;
  @IsOptional() @IsString() @MaxLength(500) comentarios?: string;
}

export class ListDocumentosQuery {
  @IsOptional() @IsIn(['PENDIENTE', 'APROBADO', 'RECHAZADO']) estatus?: string;
  @IsOptional() @Type(() => Number) @IsInt() estudianteId?: number;
}