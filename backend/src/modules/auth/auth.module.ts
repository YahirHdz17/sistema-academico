import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PermisosService } from './permisos.service';

@Module({
  imports: [JwtModule.register({})], // secretos y expiración se pasan por cada firma
  controllers: [AuthController],
  providers: [AuthService, PermisosService],
  exports: [JwtModule, PermisosService], // los usan los guards globales
})
export class AuthModule {}