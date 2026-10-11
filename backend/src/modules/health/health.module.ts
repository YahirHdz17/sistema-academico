import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

// DatabaseModule es @Global, no hace falta importarlo aquí
@Module({ controllers: [HealthController] })
export class HealthModule {}