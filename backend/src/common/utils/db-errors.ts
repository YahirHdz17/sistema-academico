import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';

/** Traduce errores de PostgreSQL a excepciones HTTP. Uso: promesa.catch(mapDbError) */
export function mapDbError(e: any): never {
  if (e instanceof HttpException) throw e;
  switch (e?.code) {
    case '23505': throw new ConflictException('Ya existe un registro con esos datos');
    case '23503': throw new BadRequestException('Referencia a un registro inexistente o en uso');
    case '23514': throw new BadRequestException('Un valor no cumple las restricciones permitidas');
    case '22P02': throw new BadRequestException('Formato de dato inválido');
    default: throw e;
  }
}