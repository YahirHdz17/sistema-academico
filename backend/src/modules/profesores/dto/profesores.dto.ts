import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateProfesorDto {
  @IsEmail() email: string;
  @IsString() @MinLength(8) @MaxLength(128) password: string;
  @IsString() @MinLength(1) @MaxLength(100) nombre: string;
  @IsString() @MinLength(1) @MaxLength(100) apellidoPaterno: string;
  @IsOptional() @IsString() @MaxLength(100) apellidoMaterno?: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;

  @IsString() @MaxLength(20) numeroEmpleado: string;
  @IsOptional() @IsString() @MaxLength(100) departamento?: string;
  @IsOptional() @IsString() @MaxLength(100) especialidad?: string;
}

export class UpdateProfesorDto {
  @IsOptional() @IsString() @MaxLength(100) departamento?: string;
  @IsOptional() @IsString() @MaxLength(100) especialidad?: string;
}