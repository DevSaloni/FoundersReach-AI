import nodemailer from 'nodemailer';
import { env, isBrevoApiConfigured, isSmtpConfigured } from '../config/env.ts';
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

let cachedBrevoAccountEmail = '';

let lastSmtpStatus: SmtpStatusSnapshot = {
  configured: isSmtpConfigured(),
  verified: false,
  provider: null,
  statusMessage: isSmtpConfigured()
    ? 'Email delivery configured; transport verification pending.'
    : 'Email credentials are not configured; email delivery is unavailable.',
};

function hasSmtpCredentials(): boolean {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function detectSmtpProvider(): string | null {
  if (isBrevoApiConfigured()) return 'Brevo HTTPS API';
  if (!hasSmtpCredentials()) return null;
  const host = env.smtp.host.toLowerCase();
  if (host.includes('brevo') || host.includes('sendinblue')) return 'Brevo SMTP';
  return 'Custom SMTP';
}

function parseSender(rawValue: string): { name: string; email: string } | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  const angleMatch = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    const email = angleMatch[2].trim().toLowerCase();
    const name = angleMatch[1].trim().replace(/^["']|["']$/g, '') || 'FoundersReach AI';
    return isValidEmailSyntax(email) ? { name, email } : null;
  }
  const email = trimmed.toLowerCase();
  return isValidEmailSyntax(email) ? { name: 'FoundersReach AI', email } : null;
}

function resolveBrevoSender(): { name: string; email: string } | null {
  const candidates = [
    env.brevoSenderEmail,
    env.smtp.from,
    cachedBrevoAccountEmail,
    env.smtp.user,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const parsed = parseSender(candidate);
    if (parsed && !parsed.email.endsWith('@smtp-brevo.com')) return parsed;
  }
  return null;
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
  const raw = err instanceof Error ? err.message : 'Email transport error';
  const cleaned = raw
    .replace(/(pass|password|secret|token|auth|api-key)=[^\s&]+/gi, '$1=[redacted]')
    .replace(/xkeysib-[^\s"']+/gi, '[redacted]')
    .replace(/xsmtpsib-[^\s"']+/gi, '[redacted]')
    .slice(0, 220);

  if (/timeout|etimedout/i.test(cleaned) && !isBrevoApiConfigured()) {
    return `${cleaned}. Note: Render Free tier blocks outbound SMTP ports (25/465/587); add BREVO_API_KEY in Render to send over HTTPS port 443.`;
  }
  return cleaned;
}

async function verifyBrevoApi(): Promise<SmtpStatusSnapshot> {
  try {
    const res = await fetch('https://api.brevo.com/v3/account', {
      method: 'GET',
      headers: {
        'api-key': env.brevoApiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const payload = (await res.json()) as { message?: string };
        if (payload.message) detail = `${detail}: ${payload.message}`;
      } catch {
        // Ignore parse error
      }
      lastSmtpStatus = {
        configured: true,
        verified: false,
        provider: 'Brevo HTTPS API',
        statusMessage: `Brevo HTTPS API verification failed (${sanitizeSmtpError(new Error(detail))}).`,
      };
      return lastSmtpStatus;
    }

    const account = (await res.json()) as { email?: string };
    if (account.email && isValidEmailSyntax(account.email)) {
      cachedBrevoAccountEmail = account.email.trim().toLowerCase();
    }

    const sender = resolveBrevoSender();
    if (!sender) {
      lastSmtpStatus = {
        configured: true,
        verified: false,
        provider: 'Brevo HTTPS API',
        statusMessage:
          'Brevo HTTPS API key verified, but sender email is missing (set SMTP_FROM or BREVO_SENDER_EMAIL).',
      };
      return lastSmtpStatus;
    }

    lastSmtpStatus = {
      configured: true,
      verified: true,
      provider: 'Brevo HTTPS API',
      statusMessage: 'Brevo HTTPS API verified and ready.',
    };
    return lastSmtpStatus;
  } catch (err) {
    lastSmtpStatus = {
      configured: true,
      verified: false,
      provider: 'Brevo HTTPS API',
      statusMessage: `Brevo HTTPS API verification failed (${sanitizeSmtpError(err)}).`,
    };
    return lastSmtpStatus;
  }
}

async function sendViaBrevoApi(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  let sender = resolveBrevoSender();
  if (!sender) {
    await verifyBrevoApi();
    sender = resolveBrevoSender();
  }
  if (!sender) {
    throw new Error(
      'Sender email address is not configured. Set SMTP_FROM or BREVO_SENDER_EMAIL to a verified Brevo sender.',
    );
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': env.brevoApiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: input.to }],
      subject: input.subject,
      textContent: input.text,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const payload = (await res.json()) as { message?: string };
      if (payload.message) detail = `${detail}: ${payload.message}`;
    } catch {
      // Ignore parse error
    }
    throw new Error(detail);
  }
}

export async function verifySmtpTransport(): Promise<SmtpStatusSnapshot> {
  const configured = isSmtpConfigured();

  if (!configured) {
    lastSmtpStatus = {
      configured: false,
      verified: false,
      provider: null,
      statusMessage:
        'Email credentials are not configured on the server; draft generation, editing, saving, and copying remain available.',
    };
    return lastSmtpStatus;
  }

  if (isBrevoApiConfigured()) {
    return verifyBrevoApi();
  }

  const provider = detectSmtpProvider();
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
        'Email credentials are not configured on the server; draft generation, editing, saving, and copying remain available.',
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
      'Email delivery is not configured on the server, so verification emails cannot be delivered.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const recipient = input.recipientEmail.trim().toLowerCase();
  const subject = 'FoundersReach AI — Verify your account email';
  const text = `Hi ${input.recipientName || 'there'},\n\nYour FoundersReach AI email verification code is: ${input.verificationCode}\n\nThis code expires in 15 minutes. Enter it in your FoundersReach AI workspace to unlock safe test-send to your own email address.\n\nIf you did not request this code, you can ignore this message.`;
  const provider = detectSmtpProvider();

  try {
    if (isBrevoApiConfigured()) {
      await sendViaBrevoApi({ to: recipient, subject, text });
    } else {
      const transporter = createTransporter();
      await transporter.sendMail({
        from: env.smtp.from || env.smtp.user,
        to: recipient,
        subject,
        text,
      });
    }
    lastSmtpStatus = {
      configured: true,
      verified: true,
      provider,
      statusMessage: `${provider || 'Email'} transport verified and ready.`,
    };
  } catch (err) {
    const detail = sanitizeSmtpError(err);
    lastSmtpStatus = {
      configured: true,
      verified: false,
      provider,
      statusMessage: `${provider || 'Email'} delivery error (${detail}).`,
    };
    const smtpErr = new Error(
      `Verification email could not be sent (${detail}).`,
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
      'Email delivery credentials are not configured on the server. Test-send delivery is disabled; you can still generate, edit, copy, and save drafts.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const sentAt = new Date().toISOString();
  const subject = `[FoundersReach Test-Send] ${input.subject}`;
  const text = `${input.body}\n\n---\nSent via FoundersReach AI Safe Test-Send Mode to your verified account email.`;
  const provider = detectSmtpProvider();

  try {
    if (isBrevoApiConfigured()) {
      await sendViaBrevoApi({ to: recipient, subject, text });
    } else {
      const transporter = createTransporter();
      await transporter.sendMail({
        from: env.smtp.from || env.smtp.user,
        to: recipient,
        subject,
        text,
      });
    }
    lastSmtpStatus = {
      configured: true,
      verified: true,
      provider,
      statusMessage: `${provider || 'Email'} transport verified and ready.`,
    };
  } catch (err) {
    const detail = sanitizeSmtpError(err);
    lastSmtpStatus = {
      configured: true,
      verified: false,
      provider,
      statusMessage: `${provider || 'Email'} delivery error (${detail}).`,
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
    message: `Test email delivered via ${provider || 'SMTP'} to your verified email (${recipient}).`,
  };
}
