import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OperacionesController } from './operaciones.controller';
import { OperacionesService } from './operaciones.service';

@Module({
  imports: [AuthModule], // MailService
  controllers: [OperacionesController],
  providers: [OperacionesService],
})
export class OperacionesModule {}