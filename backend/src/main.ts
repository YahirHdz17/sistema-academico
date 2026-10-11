import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './filters/all-exceptions';

/**
 * TRUST_PROXY:
 *  - "false" (por defecto): sin proxy delante; ignora X-Forwarded-For.
 *  - "true" o "1": confía en un salto de proxy (nginx).
 *  - número (p. ej. "2"): cantidad de saltos de proxy confiables.
 */
function resolverTrustProxy(valor = 'false'): boolean | number {
  if (valor === 'true') return 1;
  if (/^\d+$/.test(valor)) return Number(valor);
  return false;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', resolverTrustProxy(process.env.TRUST_PROXY));

  // Límite de cuerpo (el filtro global convierte el 413 en un mensaje claro)
  app.useBodyParser('json', { limit: '100kb' });
  app.useBodyParser('urlencoded', { limit: '100kb', extended: true });

  // La API solo devuelve JSON/archivos: CSP cerrada y HSTS
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts: { maxAge: 31_536_000, includeSubDomains: true },
    }),
  );

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:8080').split(','),
    credentials: true,
  });

  // Muestra la causa real de los 500 en el log y solo una referencia al cliente
  app.useGlobalFilters(new AllExceptionsFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`API escuchando en http://localhost:${port}/api`);
}
bootstrap();