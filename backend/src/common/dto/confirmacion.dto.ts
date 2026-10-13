import { IsString, MaxLength, MinLength } from 'class-validator';

/** Acciones sensibles: motivo (mín. 10 caracteres) + contraseña de quien la ejecuta */
export class ConfirmacionDto {
  @IsString() @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' }) @MaxLength(500)
  motivo: string;

  @IsString() @MaxLength(128)
  passwordConfirmacion: string;
}