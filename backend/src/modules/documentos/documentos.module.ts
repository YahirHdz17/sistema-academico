import { BadRequestException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { resolve } from 'path';
import { DocumentosController } from './documentos.controller';
import { DocumentosService } from './documentos.service';

const EXTENSIONES: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const dir = resolve(config.get<string>('UPLOADS_DIR', './uploads'));
        mkdirSync(dir, { recursive: true });
        return {
          storage: diskStorage({
            destination: dir,
            // Nombre aleatorio + extensión derivada del mime (nunca la del cliente)
            filename: (_req, file, cb) =>
              cb(null, `${randomUUID()}${EXTENSIONES[file.mimetype] ?? ''}`),
          }),
          limits: { fileSize: 10 * 1024 * 1024, files: 1 }, // 10 MB (igual que el CHECK de la BD)
          fileFilter: (_req: any, file: Express.Multer.File, cb: any) =>
            EXTENSIONES[file.mimetype]
              ? cb(null, true)
              : cb(new BadRequestException('Solo se permiten PDF, JPG o PNG'), false),
        };
      },
    }),
  ],
  controllers: [DocumentosController],
  providers: [DocumentosService],
})
export class DocumentosModule {}