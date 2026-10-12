import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { ROLES_SISTEMA } from '../../../common/constants';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import { limpiarCorreo, REGEX_GMAIL } from '../../../common/validators/campos';

const TELEFONO = /^\d{10}$/;
const MSG_TELEFONO = 'El teléfono debe tener exactamente 10 dígitos';

export class EstudiantePerfilDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  carrera: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  semestre?: number;
}

export class ProfesorPerfilDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  departamento: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  especialidad?: string;
}

export class JefePerfilDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  carrera: string;
}

export class CreateUsuarioDto {
  @Transform(limpiarCorreo)
  @MaxLength(150)
  @Matches(REGEX_GMAIL, {
    message: 'Solo se aceptan correos @gmail.com (sin "+")',
  })
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombre: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  apellidoPaterno: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  apellidoMaterno?: string;

  @Matches(TELEFONO, { message: MSG_TELEFONO })
  telefono: string;

  /** Un solo rol por usuario */
  @IsIn(ROLES_SISTEMA)
  rol: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => EstudiantePerfilDto)
  estudiante?: EstudiantePerfilDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfesorPerfilDto)
  profesor?: ProfesorPerfilDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => JefePerfilDto)
  jefe?: JefePerfilDto;
}

export class UpdateUsuarioDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  apellidoPaterno?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  apellidoMaterno?: string;

  @IsOptional()
  @Matches(TELEFONO, { message: MSG_TELEFONO })
  telefono?: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

/** Jefe de carrera -> profesor: departamento y especialidad obligatorios */
export class ConvertirProfesorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  departamento: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  especialidad: string;
}

export class ListUsuariosQuery extends PaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(ROLES_SISTEMA)
  rol?: string;
}