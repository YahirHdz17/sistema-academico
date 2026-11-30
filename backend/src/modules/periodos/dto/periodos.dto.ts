import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';

export class AbrirPeriodoDto {
  @IsIn(['ENE-JUN', 'AGO-DIC']) tipo: 'ENE-JUN' | 'AGO-DIC';
  @Type(() => Number) @IsInt() @Min(2000) @Max(2100) anio: number;
}