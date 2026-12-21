import nodemailer from 'nodemailer';
import logger from './logger';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.ethereal.email',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
});

const APP_NAME = process.env.APP_NAME || 'BarberPro';

export async function sendMagicLinkEmail(email: string, link: string): Promise<void> {
  const info = await transporter.sendMail({
    from: `"${APP_NAME}" <${process.env.SMTP_FROM || 'noreply@barberpro.com'}>`,
    to: email,
    subject: `Tu enlace de acceso a ${APP_NAME}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #333;">Acceso a ${APP_NAME}</h2>
        <p>Haz clic en el siguiente botón para iniciar sesión:</p>
        <a href="${link}" style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0;">
          Iniciar Sesión
        </a>
        <p style="color: #666; font-size: 12px;">Este enlace expira en 15 minutos. Si no solicitaste este acceso, ignora este mensaje.</p>
      </div>
    `,
  });
  logger.info({ messageId: info.messageId }, 'Magic link email sent');
}

export async function sendPasswordResetEmail(email: string, link: string): Promise<void> {
  const info = await transporter.sendMail({
    from: `"${APP_NAME}" <${process.env.SMTP_FROM || 'noreply@barberpro.com'}>`,
    to: email,
    subject: `Restablecer contraseña - ${APP_NAME}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #333;">Restablecer contraseña</h2>
        <p>Recibiste este porque solicitaste restablecer tu contraseña.</p>
        <a href="${link}" style="display: inline-block; background: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0;">
          Restablecer Contraseña
        </a>
        <p style="color: #666; font-size: 12px;">Este enlace expira en 1 hora. Si no solicitaste este cambio, ignora este mensaje.</p>
      </div>
    `,
  });
  logger.info({ messageId: info.messageId }, 'Password reset email sent');
}

export async function sendBookingConfirmationEmail(
  email: string,
  data: {
    clientName: string;
    service: string;
    date: string;
    time: string;
    professional: string;
    branch: string;
  }
): Promise<void> {
  const info = await transporter.sendMail({
    from: `"${APP_NAME}" <${process.env.SMTP_FROM || 'noreply@barberpro.com'}>`,
    to: email,
    subject: `Reserva confirmada - ${APP_NAME}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #333;">¡Reserva confirmada!</h2>
        <p>Hola <strong>${data.clientName}</strong>,</p>
        <p>Tu reserva ha sido creada exitosamente:</p>
        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Servicio:</strong> ${data.service}</p>
          <p style="margin: 4px 0;"><strong>Fecha:</strong> ${data.date}</p>
          <p style="margin: 4px 0;"><strong>Hora:</strong> ${data.time}</p>
          <p style="margin: 4px 0;"><strong>Profesional:</strong> ${data.professional}</p>
          <p style="margin: 4px 0;"><strong>Sucursal:</strong> ${data.branch}</p>
        </div>
        <p style="color: #666; font-size: 12px;">Si necesitas cancelar o modificar tu cita, hazlo desde la sección "Mis Citas".</p>
      </div>
    `,
  });
  logger.info({ messageId: info.messageId }, 'Booking confirmation email sent');
}

export async function sendBookingCancellationEmail(
  email: string,
  data: {
    clientName: string;
    service: string;
    date: string;
    time: string;
  }
): Promise<void> {
  const info = await transporter.sendMail({
    from: `"${APP_NAME}" <${process.env.SMTP_FROM || 'noreply@barberpro.com'}>`,
    to: email,
    subject: `Reserva cancelada - ${APP_NAME}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #333;">Reserva cancelada</h2>
        <p>Hola <strong>${data.clientName}</strong>,</p>
        <p>Tu reserva ha sido cancelada:</p>
        <div style="background: #fef2f2; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #dc2626;">
          <p style="margin: 4px 0;"><strong>Servicio:</strong> ${data.service}</p>
          <p style="margin: 4px 0;"><strong>Fecha:</strong> ${data.date}</p>
          <p style="margin: 4px 0;"><strong>Hora:</strong> ${data.time}</p>
        </div>
        <p style="color: #666; font-size: 12px;">Si esto fue un error, puedes crear una nueva reserva desde la app.</p>
      </div>
    `,
  });
  logger.info({ messageId: info.messageId }, 'Booking cancellation email sent');
}
