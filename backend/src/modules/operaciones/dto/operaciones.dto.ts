import { IsInt, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from 'class-validator';

class ConfirmacionDto {
  @IsString() @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' }) @MaxLength(500)
  motivo: string;

  @IsString() @MaxLength(128)
  passwordConfirmacion: string;
}

export class CerrarPeriodoDto extends ConfirmacionDto {
  @Matches(/^(ENE-JUN|AGO-DIC) \d{4}$/) periodo: string;
}

export class LimpiarCalificacionDto extends ConfirmacionDto {
  @IsInt() @Min(1) calificacionId: number;
}

export class ReiniciarPasswordDto extends ConfirmacionDto {
  @IsUUID() usuarioId: string;
  @IsString() @MinLength(8) @MaxLength(128) nuevaPassword: string;
}
