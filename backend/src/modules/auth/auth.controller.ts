import { Body, Controller, Get, Headers, HttpCode, Ip, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  CambiarPasswordDto, ForgotPasswordDto, LoginDto, RefreshDto, ResetPasswordDto, UpdatePerfilDto,
} from './dto/auth.dto';
import { CurrentUser, Public } from '../../common/decorators';
import { AuthUser } from '../../common/interfaces/auth.interfaces';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    return this.auth.login(dto, ip, userAgent);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @HttpCode(200)
  @Post('logout')
  logout(@CurrentUser() user: AuthUser) {
    return this.auth.logout(user.userId);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const perfil = await this.auth.me(user.userId);
    return { ...perfil, permisos: user.permisos };
  }

  @Patch('me')
  actualizarPerfil(@CurrentUser() user: AuthUser, @Body() dto: UpdatePerfilDto, @Ip() ip: string) {
    return this.auth.actualizarPerfil(user.userId, dto, ip);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('cambiar-password')
  cambiarPassword(@CurrentUser() user: AuthUser, @Body() dto: CambiarPasswordDto, @Ip() ip: string) {
    return this.auth.cambiarPassword(user.userId, dto, ip);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.solicitarRecuperacion(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto, @Ip() ip: string) {
    return this.auth.restablecerPassword(dto.token, dto.nuevaPassword, ip);
  }
}