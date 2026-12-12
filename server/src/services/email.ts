import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../lib/logger';

export type EmailDelivery = 'sent' | 'not_configured' | 'failed';

const transport = env.emailConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 587,
      secure: (env.SMTP_PORT ?? 587) === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export async function sendEmail(to: string, subject: string, text: string): Promise<EmailDelivery> {
  if (!transport) {
    logger.warn('Email not sent: SMTP is not configured', { subject });
    return 'not_configured';
  }
  try {
    await transport.sendMail({ from: env.SMTP_FROM, to, subject, text });
    return 'sent';
  } catch (err) {
    logger.error('Email delivery failed', { subject, error: (err as Error).message });
    return 'failed';
  }
}
