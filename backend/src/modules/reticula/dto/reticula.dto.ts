import {
  IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength,
} from 'class-validator';

export class ImportarReticulaDto {
  /** Contenido del CSV como texto (el límite de 100 kb del body protege al servidor) */
  @IsString() @MaxLength(95_000, { message: 'El archivo es demasiado grande' })
  csv: string;

  /** Solo el administrador la indica; el jefe usa siempre su carrera */
  @IsOptional() @IsString() @MaxLength(120)
  carrera?: string;

  /** true = solo vista previa, no guarda nada */
  @IsBoolean()
  simular: boolean;
}

export class CreateMateriaDto {
  @IsString() @MinLength(2) @MaxLength(150) nombre: string;
  @IsInt() @Min(1) @Max(12) semestre: number;
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
}

export class UpdateMateriaDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150) nombre?: string;
  @IsOptional() @IsInt() @Min(1) @Max(12) semestre?: number;
}

export class ListReticulaQuery {
  @IsOptional() @IsString() @MaxLength(120) carrera?: string;
}