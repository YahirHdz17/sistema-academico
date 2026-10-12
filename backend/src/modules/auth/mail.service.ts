import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  private crearTransporter() {
    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get('SMTP_PORT', 587));
    const secure = this.config.get<string>('SMTP_SECURE') === 'true';
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');
    const from = this.config.get<string>('SMTP_FROM');
    const frontendUrl = this.config.get<string>('FRONTEND_URL');

    if (!host || !user || !pass || !from || !frontendUrl) {
      this.logger.error('Configuración SMTP incompleta');
      throw new InternalServerErrorException('El servicio de correo no está disponible');
    }
    return {
      from,
      frontendUrl,
      transporter: nodemailer.createTransport({ host, port, secure, auth: { user, pass } }),
    };
  }

  async enviarRecuperacion(email: string, token: string): Promise<void> {
    const { transporter, from, frontendUrl } = this.crearTransporter();
    const enlace = new URL('/reset-password', frontendUrl);
    enlace.searchParams.set('token', token);
    const expires = this.config.get('PASSWORD_RESET_EXPIRES_MINUTES', '30');

    await transporter.sendMail({
      from,
      to: email,
      subject: 'Recuperación de contraseña - Sistema Académico',
      text: [
        'Hola:',
        '',
        'Recibimos una solicitud para restablecer tu contraseña.',
        '',
        `Abre el siguiente enlace: ${enlace.toString()}`,
        '',
        `El enlace tiene una validez de ${expires} minutos.`,
        '',
        'Si no solicitaste este cambio, ignora este mensaje.',
        '',
        'Sistema Académico',
      ].join('\n'),
    });
  }

  /** Envía la contraseña temporal (alta de usuario o reinicio por el administrador) */
  async enviarCredenciales(
    email: string,
    nombre: string,
    passwordTemporal: string,
    tipo: 'alta' | 'reinicio' = 'alta',
  ): Promise<void> {
    const { transporter, from, frontendUrl } = this.crearTransporter();
    const login = new URL('/login', frontendUrl).toString();

    await transporter.sendMail({
      from,
      to: email,
      subject:
        tipo === 'alta'
          ? 'Tu cuenta del Sistema Académico'
          : 'Contraseña temporal - Sistema Académico',
      text: [
        `Hola ${nombre}:`,
        '',
        tipo === 'alta'
          ? 'Se creó tu cuenta en el Sistema Académico.'
          : 'Un administrador restableció el acceso a tu cuenta.',
        '',
        `Correo: ${email}`,
        `Contraseña temporal: ${passwordTemporal}`,
        '',
        `Ingresa en: ${login}`,
        'Te recomendamos cambiarla en tu perfil después de iniciar sesión.',
        '',
        'Sistema Académico',
      ].join('\n'),
    });
  }
}