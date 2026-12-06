import nodemailer from 'nodemailer';
import { env, isSmtpConfigured } from '../config/env.ts';
import { isValidEmailSyntax } from './emailValidator.ts';

export interface TestSendInput {
  recipientEmail: string;
  subject: string;
  body: string;
}

export interface TestSendResult {
  delivered: boolean;
  mode: 'smtp';
  recipientEmail: string;
  sentAt: string;
  message: string;
}

export interface SmtpStatusSnapshot {
  configured: boolean;
  verified: boolean;
  provider: string | null;
  statusMessage: string;
}

let lastSmtpStatus: SmtpStatusSnapshot = {
  configured: isSmtpConfigured(),
  verified: false,
  provider: null,
  statusMessage: isSmtpConfigured()
    ? 'SMTP configured; transport verification pending.'
    : 'SMTP credentials are not configured; email delivery is unavailable.',
};

function detectSmtpProvider(): string | null {
  if (!isSmtpConfigured()) return null;
  const host = env.smtp.host.toLowerCase();
  if (host.includes('brevo') || host.includes('sendinblue')) return 'Brevo SMTP';
  return 'Custom SMTP';
}

function createTransporter() {
  return nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
}

function sanitizeSmtpError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'SMTP transport error';
  return raw
    .replace(/(pass|password|secret|token|auth)=[^\s&]+/gi, '$1=[redacted]')
    .slice(0, 220);
}

export async function verifySmtpTransport(): Promise<SmtpStatusSnapshot> {
  const configured = isSmtpConfigured();
  const provider = detectSmtpProvider();

  if (!configured) {
    lastSmtpStatus = {
      configured: false,
      verified: false,
      provider: null,
      statusMessage:
        'SMTP credentials are not configured on the server; draft generation, editing, saving, and copying remain available.',
    };
    return lastSmtpStatus;
  }

  const transporter = createTransporter();
  try {
    await Promise.race([
      transporter.verify(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('SMTP verification timed out after 5s')), 5000),
      ),
    ]);
    lastSmtpStatus = {
      configured: true,
      verified: true,
      provider,
      statusMessage: `${provider || 'SMTP'} transport verified and ready.`,
    };
  } catch (err) {
    const detail = sanitizeSmtpError(err);
    lastSmtpStatus = {
      configured: true,
      verified: false,
      provider,
      statusMessage: `${provider || 'SMTP'} transport verification failed (${detail}).`,
    };
  }
  return lastSmtpStatus;
}

export function getSmtpStatusSnapshot(): SmtpStatusSnapshot {
  if (!isSmtpConfigured()) {
    return {
      configured: false,
      verified: false,
      provider: null,
      statusMessage:
        'SMTP credentials are not configured on the server; draft generation, editing, saving, and copying remain available.',
    };
  }
  return lastSmtpStatus;
}

export async function sendAccountVerificationEmail(input: {
  recipientEmail: string;
  recipientName: string;
  verificationCode: string;
}): Promise<void> {
  if (!isSmtpConfigured()) {
    const err = new Error(
      'SMTP is not configured on the server, so verification emails cannot be delivered.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const transporter = createTransporter();
  try {
    await transporter.sendMail({
      from: env.smtp.from || env.smtp.user,
      to: input.recipientEmail.trim().toLowerCase(),
      subject: 'FoundersReach AI — Verify your account email',
      text: `Hi ${input.recipientName || 'there'},\n\nYour FoundersReach AI email verification code is: ${input.verificationCode}\n\nThis code expires in 15 minutes. Enter it in your FoundersReach AI workspace to unlock safe test-send to your own email address.\n\nIf you did not request this code, you can ignore this message.`,
    });
    lastSmtpStatus = {
      configured: true,
      verified: true,
      provider: detectSmtpProvider(),
      statusMessage: `${detectSmtpProvider() || 'SMTP'} transport verified and ready.`,
    };
  } catch (err) {
    const detail = sanitizeSmtpError(err);
    lastSmtpStatus = {
      configured: true,
      verified: false,
      provider: detectSmtpProvider(),
      statusMessage: `${detectSmtpProvider() || 'SMTP'} delivery error (${detail}).`,
    };
    const smtpErr = new Error(
      `Verification email could not be sent via SMTP (${detail}).`,
    ) as Error & { status?: number };
    smtpErr.status = 502;
    throw smtpErr;
  }
}

export async function sendSafeTestEmail(input: TestSendInput): Promise<TestSendResult> {
  const recipient = input.recipientEmail.trim().toLowerCase();
  if (!isValidEmailSyntax(recipient)) {
    throw new Error('Recipient email address has invalid syntax.');
  }

  if (!isSmtpConfigured()) {
    const err = new Error(
      'SMTP credentials are not configured on the server. Test-send delivery is disabled; you can still generate, edit, copy, and save drafts.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const sentAt = new Date().toISOString();
  const transporter = createTransporter();

  try {
    await transporter.sendMail({
      from: env.smtp.from || env.smtp.user,
      to: recipient,
      subject: `[FoundersReach Test-Send] ${input.subject}`,
      text: `${input.body}\n\n---\nSent via FoundersReach AI Safe Test-Send Mode to your verified account email.`,
    });
    lastSmtpStatus = {
      configured: true,
      verified: true,
      provider: detectSmtpProvider(),
      statusMessage: `${detectSmtpProvider() || 'SMTP'} transport verified and ready.`,
    };
  } catch (err) {
    const detail = sanitizeSmtpError(err);
    lastSmtpStatus = {
      configured: true,
      verified: false,
      provider: detectSmtpProvider(),
      statusMessage: `${detectSmtpProvider() || 'SMTP'} delivery error (${detail}).`,
    };
    const smtpErr = new Error(
      `SMTP test delivery failed (email was NOT sent or marked Test Sent): ${detail}`,
    ) as Error & {
      status?: number;
    };
    smtpErr.status = 502;
    throw smtpErr;
  }

  return {
    delivered: true,
    mode: 'smtp',
    recipientEmail: recipient,
    sentAt,
    message: `Test email delivered via ${detectSmtpProvider() || 'SMTP'} to your verified email (${recipient}).`,
  };
}
