
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PermisosService } from './permisos.service';
import { MailService } from './mail.service';

@Module({
  imports: [
    JwtModule.register({}),
  ],
  controllers: [
    AuthController,
  ],
  providers: [
    AuthService,
    PermisosService,
    MailService,
  ],
  exports: [
    JwtModule,
    PermisosService,
  ],
})
export class AuthModule {}
