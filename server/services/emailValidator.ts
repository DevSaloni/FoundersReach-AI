import dns from 'node:dns/promises';
import type { VerificationStatus } from '../types.ts';

export interface EmailVerificationResult {
  email: string;
  syntaxValid: boolean;
  domain: string | null;
  mxRecords: Array<{ exchange: string; priority: number }>;
  status: VerificationStatus;
  note: string;
  checkedAt: string;
}

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function isValidEmailSyntax(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return EMAIL_REGEX.test(trimmed);
}

export async function verifyEmailAddress(rawEmail: string): Promise<EmailVerificationResult> {
  const email = rawEmail.trim().toLowerCase();
  const checkedAt = new Date().toISOString();

  if (!isValidEmailSyntax(email)) {
    return {
      email,
      syntaxValid: false,
      domain: null,
      mxRecords: [],
      status: 'invalid_syntax',
      note: 'Email syntax is invalid.',
      checkedAt,
    };
  }

  const domain = email.split('@')[1] || null;
  if (!domain) {
    return {
      email,
      syntaxValid: false,
      domain: null,
      mxRecords: [],
      status: 'invalid_syntax',
      note: 'Missing email domain.',
      checkedAt,
    };
  }

  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS MX lookup timed out')), 4000),
      ),
    ]);

    const sorted = [...records].sort((a, b) => a.priority - b.priority);
    if (sorted.length > 0) {
      return {
        email,
        syntaxValid: true,
        domain,
        mxRecords: sorted.map((r) => ({ exchange: r.exchange, priority: r.priority })),
        status: 'mx_record_found',
        note: `Found ${sorted.length} MX record(s) for ${domain} (primary: ${sorted[0].exchange}). Note: MX records confirm the domain accepts mail, not that this specific individual mailbox exists.`,
        checkedAt,
      };
    }

    return {
      email,
      syntaxValid: true,
      domain,
      mxRecords: [],
      status: 'domain_unavailable',
      note: `No MX records found for domain ${domain}.`,
      checkedAt,
    };
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN') {
      return {
        email,
        syntaxValid: true,
        domain,
        mxRecords: [],
        status: 'domain_unavailable',
        note: `Domain ${domain} has no active DNS MX record (${code}).`,
        checkedAt,
      };
    }

    return {
      email,
      syntaxValid: true,
      domain,
      mxRecords: [],
      status: 'unknown',
      note: 'DNS MX lookup could not complete in this network environment; status remains unverified.',
      checkedAt,
    };
  }
}
