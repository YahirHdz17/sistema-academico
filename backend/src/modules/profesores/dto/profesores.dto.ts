import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { limpiarCorreo, REGEX_GMAIL } from '../../../common/validators/campos';

export class CreateProfesorDto {
  @Transform(limpiarCorreo)
  @MaxLength(150)
  @Matches(REGEX_GMAIL, { message: 'Solo se aceptan correos @gmail.com (sin "+")' })
  email: string;

  @IsString() @MinLength(1) @MaxLength(100) nombre: string;
  @IsString() @MinLength(1) @MaxLength(100) apellidoPaterno: string;
  @IsOptional() @IsString() @MaxLength(100) apellidoMaterno?: string;
  @Matches(/^\d{10}$/, { message: 'El teléfono debe tener exactamente 10 dígitos' }) telefono: string;
  @IsString() @IsNotEmpty() @MaxLength(100) departamento: string;
  @IsOptional() @IsString() @MaxLength(100) especialidad?: string;
}

export class UpdateProfesorDto {
  @IsOptional() @IsString() @MaxLength(100) departamento?: string;
  @IsOptional() @IsString() @MaxLength(100) especialidad?: string;
}