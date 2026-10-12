import {
  BadRequestException, ConflictException, HttpException, Logger, ServiceUnavailableException,
} from '@nestjs/common';

const log = new Logger('DB');

/** Traduce errores de PostgreSQL a excepciones HTTP. Uso: promesa.catch(mapDbError) */
export function mapDbError(e: any): never {
  if (e instanceof HttpException) throw e;
  switch (e?.code) {
    case '23505': throw new ConflictException('Ya existe un registro con esos datos');
    case '23503': throw new BadRequestException('Referencia a un registro inexistente o en uso');
    case '23502':
      throw new BadRequestException(`Falta un dato obligatorio${e.column ? `: ${e.column}` : ''}`);
    case '23514': throw new BadRequestException('Un valor no cumple las restricciones permitidas');
    case '22001': throw new BadRequestException('Un texto excede la longitud permitida');
    case '22P02': throw new BadRequestException('Formato de dato inválido');
    case '40P01':
      throw new ServiceUnavailableException('Conflicto temporal con otra operación. Intenta de nuevo.');
    case '42P01':
    case '42703':
      log.error(`Base de datos desactualizada: ${e.code} ${e.message}`);
      throw new ServiceUnavailableException('Base de datos desactualizada. Contacta al administrador.');
    default: throw e;
  }
}