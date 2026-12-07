import crypto from 'node:crypto';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { env } from '../config/env.ts';
import { store } from '../services/store.ts';
import type { UserRecord } from '../types.ts';

export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

interface TokenPayload {
  sub: string;
  email: string;
  exp: number;
}

export function signAuthToken(user: UserRecord): string {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.authSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', env.authSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: UserRecord) {
  const {
    passwordHash: _removed,
    emailVerificationTokenHash: _tokenRemoved,
    emailVerificationExpiresAt: _expRemoved,
    ...safe
  } = user;
  return {
    ...safe,
    emailVerified: safe.isDemo ? false : Boolean(safe.emailVerified),
  };
}

export const SESSION_COOKIE_NAME = 'fr_session';

function parseCookieValue(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return '';
}

export function isAllowedRequestOrigin(req: Request, originHeader: string): boolean {
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost || req.headers.host || '';
  const requestHost = rawHost.split(',')[0]?.trim().toLowerCase();
  if (requestHost && parsedOrigin.host.toLowerCase() === requestHost) {
    return true;
  }

  if (env.corsOrigins.includes(parsedOrigin.origin)) {
    return true;
  }

  if (
    env.nodeEnv !== 'production' &&
    (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

type SessionCookieOptions = CookieOptions & { partitioned?: boolean };

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieOptions: SessionCookieOptions = {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
  res.cookie(SESSION_COOKIE_NAME, token, cookieOptions);
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieOptions: SessionCookieOptions = {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  };
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
    const token = bearerToken || cookieToken;

    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    const isMutation =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';
    if (!bearerToken && cookieToken && isMutation) {
      const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
      const hasCustomHeader = Boolean(req.headers['x-requested-with']);
      const originAllowed = originHeader ? isAllowedRequestOrigin(req, originHeader) : false;
      if (!originAllowed && !hasCustomHeader) {
        res.status(403).json({ error: 'Cross-site request blocked. Please refresh and sign in again.' });
        return;
      }
    }

    const payload = verifyAuthToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
      return;
    }

    const user = await store.findUserById(payload.sub);
    if (!user) {
      res.status(401).json({ error: 'Account not found. Please sign in again.' });
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
