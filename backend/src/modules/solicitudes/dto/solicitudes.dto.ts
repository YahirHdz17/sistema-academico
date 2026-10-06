import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TIPOS_SOLICITUD } from '../../../common/constants';

export class CreateSolicitudDto {
  @IsIn(TIPOS_SOLICITUD) tipo: string;
  @IsString() @MinLength(3) @MaxLength(200) asunto: string;
  @IsOptional() @IsString() @MaxLength(2000) descripcion?: string;
}

export class ResolverSolicitudDto {
  @IsIn(['EN_REVISION', 'APROBADA', 'RECHAZADA']) estatus: string;
  @IsOptional() @IsString() @MaxLength(2000) respuesta?: string;
}

export class ListSolicitudesQuery {
  @IsOptional() @IsIn(['PENDIENTE', 'EN_REVISION', 'APROBADA', 'RECHAZADA', 'CANCELADA']) estatus?: string;
  @IsOptional() @IsIn(TIPOS_SOLICITUD) tipo?: string;
}