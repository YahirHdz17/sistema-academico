import { Type } from 'class-transformer';
import {
  ArrayNotEmpty, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional,
  IsString, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { ROLES_SISTEMA } from '../../../common/constants';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class EstudiantePerfilDto {
  @IsString() @MaxLength(20) matricula: string;
  @IsString() @MaxLength(120) carrera: string;
  @IsOptional() @IsInt() @Min(1) @Max(14) semestre?: number;
}

export class ProfesorPerfilDto {
  @IsString() @MaxLength(20) numeroEmpleado: string;
  @IsOptional() @IsString() @MaxLength(100) departamento?: string;
  @IsOptional() @IsString() @MaxLength(100) especialidad?: string;
}

export class CreateUsuarioDto {
  @IsEmail() email: string;
  @IsString() @MinLength(8) @MaxLength(128) password: string;
  @IsString() @MinLength(1) @MaxLength(100) nombre: string;
  @IsString() @MinLength(1) @MaxLength(100) apellidoPaterno: string;
  @IsOptional() @IsString() @MaxLength(100) apellidoMaterno?: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;

  @IsArray() @ArrayNotEmpty() @IsIn(ROLES_SISTEMA, { each: true })
  roles: string[];

  @IsOptional() @ValidateNested() @Type(() => EstudiantePerfilDto)
  estudiante?: EstudiantePerfilDto;

  @IsOptional() @ValidateNested() @Type(() => ProfesorPerfilDto)
  profesor?: ProfesorPerfilDto;
}

export class UpdateUsuarioDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) nombre?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) apellidoPaterno?: string;
  @IsOptional() @IsString() @MaxLength(100) apellidoMaterno?: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;
  @IsOptional() @IsBoolean() activo?: boolean;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(128) password?: string;
}

export class AsignarRolesDto {
  @IsArray() @ArrayNotEmpty() @IsIn(ROLES_SISTEMA, { each: true })
  roles: string[];
}

export class ListUsuariosQuery extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(ROLES_SISTEMA) rol?: string;
}