import { Type } from 'class-transformer';
import {
  IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min,
  Validate, ValidationArguments, ValidatorConstraint, ValidatorConstraintInterface,
} from 'class-validator';

const PERIODO = /^(ENE-JUN|AGO-DIC) \d{4}$/; // ej. ENE-JUN 2026
const MSG_PERIODO = 'El periodo debe ser ENE-JUN AAAA o AGO-DIC AAAA (ej. ENE-JUN 2026)';

/** El año del periodo no puede ser anterior al año actual */
@ValidatorConstraint({ name: 'anioNoPasado', async: false })
class AnioNoPasado implements ValidatorConstraintInterface {
  validate(valor: unknown) {
    if (typeof valor !== 'string' || !PERIODO.test(valor)) return true; // ya lo avisa @Matches
    return Number(valor.slice(-4)) >= new Date().getFullYear();
  }
  defaultMessage(_: ValidationArguments) {
    return `El periodo no puede ser de un año anterior a ${new Date().getFullYear()}`;
  }
}

export class CreateGrupoDto {
  /** La materia se elige de la retícula; el nombre se copia de ahí */
  @IsInt() materiaId: number;
  /** Solo la usa el administrador; al jefe se le fuerza su carrera */
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @Matches(PERIODO, { message: MSG_PERIODO }) @Validate(AnioNoPasado) periodo: string;
  @IsOptional() @IsInt() profesorId?: number;
  @IsOptional() @IsInt() @Min(1) @Max(200) cupoMaximo?: number;
}

export class UpdateGrupoDto {
  @IsOptional() @IsInt() materiaId?: number;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
  @IsOptional() @Matches(PERIODO, { message: MSG_PERIODO }) @Validate(AnioNoPasado) periodo?: string;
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