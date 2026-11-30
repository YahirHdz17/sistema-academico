import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateGrupoDto {
  /** La materia se elige de la retícula; el periodo es el vigente (lo pone el servidor) */
  @IsInt() materiaId: number;
  /** Solo la usa el administrador; al jefe se le fuerza su carrera */
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @IsOptional() @IsInt() profesorId?: number;
  @IsOptional() @IsInt() @Min(1) @Max(200) cupoMaximo?: number;
}

export class UpdateGrupoDto {
  @IsOptional() @IsInt() materiaId?: number;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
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