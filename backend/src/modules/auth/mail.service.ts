
import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async enviarRecuperacion(
    email: string,
    token: string,
  ): Promise<void> {
    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get('SMTP_PORT', 587));
    const secure = this.config.get<string>('SMTP_SECURE') === 'true';
    const user = this.config.get<string>('SMTP_USER');
    const password = this.config.get<string>('SMTP_PASSWORD');
    const from = this.config.get<string>('SMTP_FROM');
    const frontendUrl = this.config.get<string>('FRONTEND_URL');

    if (!host || !user || !password || !from || !frontendUrl) {
      this.logger.error('Configuración SMTP incompleta');
      throw new InternalServerErrorException(
        'El servicio de correo no está disponible',
      );
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass: password,
      },
    });

    const enlace = new URL('/reset-password', frontendUrl);
    enlace.searchParams.set('token', token);

    const expires = this.config.get(
      'PASSWORD_RESET_EXPIRES_MINUTES',
      '30',
    );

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
}
