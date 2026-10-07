import { Type } from 'class-transformer';
import {
  IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min,
} from 'class-validator';

const PERIODO = /^\d{4}-[1-3]$/; // ej. 2026-2

export class CreateGrupoDto {
  @Matches(/^\d{5}$/, { message: 'La clave debe tener exactamente 5 dígitos' }) clave: string;
  @IsString() @MaxLength(150) materia: string;
  @IsString() @MaxLength(120) carrera: string;
  @Matches(PERIODO, { message: 'periodo debe tener formato AAAA-N (ej. 2026-2)' }) periodo: string;
  @IsOptional() @IsInt() profesorId?: number;
  @IsOptional() @IsInt() @Min(1) @Max(200) cupoMaximo?: number;
}

export class UpdateGrupoDto {
  @IsOptional() @Matches(/^\d{5}$/, { message: 'La clave debe tener exactamente 5 dígitos' }) clave?: string;
  @IsOptional() @IsString() @MaxLength(150) materia?: string;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @IsOptional() @Matches(PERIODO) periodo?: string;
  @IsOptional() @IsInt() profesorId?: number | null; // null = quitar profesor
  @IsOptional() @IsInt() @Min(1) @Max(200) cupoMaximo?: number;
  @IsOptional() @IsBoolean() activo?: boolean;
}

export class AsignarAlumnoDto {
  @IsInt() estudianteId: number;
}

export class ListGruposQuery {
  @IsOptional() @IsString() @MaxLength(20) periodo?: string;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @IsOptional() @Type(() => Number) @IsInt() profesorId?: number;
  @IsOptional() @IsIn(['true', 'false']) activo?: string;
}