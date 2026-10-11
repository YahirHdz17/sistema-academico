import {
  ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Excepciones');

  catch(ex: any, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const res = http.getResponse();
    const req = http.getRequest();
    if (res.headersSent) return;

    // Errores controlados (400, 401, 403, 404, 409...)
    if (ex instanceof HttpException) {
      return res.status(ex.getStatus()).json(ex.getResponse());
    }

    // Errores de body-parser (JSON mal formado, cuerpo > 100 kb): no son un 500
    const status = ex?.status ?? ex?.statusCode;
    if (ex?.expose && status >= 400 && status < 500) {
      return res.status(status).json({
        statusCode: status,
        message: status === 413 ? 'El cuerpo de la petición es demasiado grande' : 'Petición inválida',
      });
    }

    // Inesperados: la causa real va al log; al cliente solo una referencia
    const ref = randomUUID().slice(0, 8);
    this.log.error(
      `[${ref}] ${req.method} ${req.url} code=${ex?.code} ${ex?.message}`,
      ex?.stack,
    );
    return res.status(500).json({
      statusCode: 500,
      message: `Error interno (ref ${ref}). Contacta al administrador.`,
    });
  }
}