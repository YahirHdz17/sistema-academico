import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { limpiarCorreo, PasswordSegura } from '../../../common/validators/campos';

export class LoginDto {
  @Transform(limpiarCorreo)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;

  /** Token de Cloudflare Turnstile (se exige tras el 2.º fallo) */
  @IsOptional() @IsString() @MaxLength(2048)
  turnstileToken?: string;

  /** Honeypot: un humano nunca lo llena */
  @IsOptional() @IsString() @MaxLength(200)
  website?: string;
}

export class RefreshDto {
  @IsString()
  refreshToken: string;
}

export class ForgotPasswordDto {
  @Transform(limpiarCorreo)
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(1)
  token: string;

  @PasswordSegura()
  nuevaPassword: string;
}

export class CambiarPasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  passwordActual: string;

  @PasswordSegura()
  nuevaPassword: string;
}

export class UpdatePerfilDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) nombre?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) apellidoPaterno?: string;
  @IsOptional() @IsString() @MaxLength(100) apellidoMaterno?: string;
  @IsOptional()
  @Matches(/^\d{10}$/, { message: 'El teléfono debe tener exactamente 10 dígitos' })
  telefono?: string;
}