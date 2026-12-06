import crypto from 'node:crypto';
import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.ts';
import {
  type AuthenticatedRequest,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  sanitizeUser,
  setSessionCookie,
  signAuthToken,
  verifyPassword,
} from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { getAiProviderStatus } from '../services/aiService.ts';
import {
  getSmtpStatusSnapshot,
  sendAccountVerificationEmail,
} from '../services/emailSender.ts';
import { isValidEmailSyntax } from '../services/emailValidator.ts';
import { DEMO_USER } from '../services/seedData.ts';
import { store } from '../services/store.ts';
import type { UserRecord } from '../types.ts';

const router = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const verificationRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: 'email-verify',
  message: 'Too many verification attempts. Please wait before requesting another code.',
});

function hashVerificationCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
}

function generateVerificationCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

router.get('/status', (_req, res) => {
  const db = getDatabaseStatus();
  const smtp = getSmtpStatusSnapshot();
  res.json({
    databaseMode: db.mode,
    databaseName: db.databaseName,
    smtpConfigured: smtp.configured,
    smtpVerified: smtp.verified,
    smtpProvider: smtp.provider,
    smtpStatusMessage: smtp.statusMessage,
    aiProviders: getAiProviderStatus(),
    demoAccountAvailable: true,
  });
});

router.post(
  '/signup',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!email || typeof email !== 'string' || !isValidEmailSyntax(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await store.findUserByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const now = new Date().toISOString();
    const code = generateVerificationCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const smtp = getSmtpStatusSnapshot();

    let verificationEmailSent = false;
    let verificationNotice =
      'SMTP is not configured on the server; email verification delivery is unavailable right now.';

    if (smtp.configured) {
      try {
        await sendAccountVerificationEmail({
          recipientEmail: normalizedEmail,
          recipientName: name.trim(),
          verificationCode: code,
        });
        verificationEmailSent = true;
        verificationNotice = `Verification code sent to ${normalizedEmail}.`;
      } catch (err) {
        verificationNotice =
          err instanceof Error
            ? err.message
            : 'SMTP delivery failed while sending verification email.';
      }
    }

    const newUser: UserRecord = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      isDemo: false,
      emailVerified: false,
      emailVerificationTokenHash: verificationEmailSent ? hashVerificationCode(code) : null,
      emailVerificationExpiresAt: verificationEmailSent ? expiresAt : null,
      emailVerificationSentAt: verificationEmailSent ? now : null,
      profile: {
        fullName: name.trim(),
        email: normalizedEmail,
        education: '',
        degree: '',
        skills: [],
        programmingLanguages: [],
        frameworks: [],
        databases: [],
        workExperience: [],
        internships: [],
        projects: [],
        careerInterests: [],
        resumeFileName: null,
        resumeRawText: '',
        resumeExtractedAt: null,
      },
      preferences: {
        preferredRoles: [],
        preferredLocations: [],
        preferredIndustries: [],
        startupStages: [],
        workMode: 'Any',
      },
      createdAt: now,
      updatedAt: now,
    };

    const created = await store.createUser(newUser);
    const token = signAuthToken(created);
    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      user: sanitizeUser(created),
      verificationEmailSent,
      verificationNotice,
    });
  }),
);

router.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = await store.findUserByEmail(email);
    if (!user || user.isDemo || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(user);
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: sanitizeUser(user),
    });
  }),
);

router.post(
  '/demo',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    let demoUser = await store.findUserById(DEMO_USER.id);
    if (!demoUser) {
      demoUser = await store.createUser(structuredClone({ ...DEMO_USER, emailVerified: false }));
    } else if (demoUser.emailVerified) {
      demoUser =
        (await store.updateUser(demoUser.id, { emailVerified: false })) || demoUser;
    }
    const token = signAuthToken(demoUser);
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: sanitizeUser(demoUser),
    });
  }),
);

router.post(
  '/request-verification',
  requireAuth,
  verificationRateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.isDemo) {
      res.status(403).json({
        error:
          'Demo accounts cannot be verified or used for test-send. Create your own account with a real email address.',
      });
      return;
    }
    if (req.user.emailVerified) {
      res.json({
        alreadyVerified: true,
        user: sanitizeUser(req.user),
        message: 'Your account email is already verified.',
      });
      return;
    }

    const code = generateVerificationCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const sentAt = new Date().toISOString();

    await sendAccountVerificationEmail({
      recipientEmail: req.user.email,
      recipientName: req.user.profile.fullName || req.user.name,
      verificationCode: code,
    });

    const updated = await store.updateUser(req.user.id, {
      emailVerificationTokenHash: hashVerificationCode(code),
      emailVerificationExpiresAt: expiresAt,
      emailVerificationSentAt: sentAt,
    });

    res.json({
      ok: true,
      message: `A 6-digit verification code was sent to ${req.user.email}. It expires in 15 minutes.`,
      user: updated ? sanitizeUser(updated) : sanitizeUser(req.user),
    });
  }),
);

router.post(
  '/verify-email',
  requireAuth,
  verificationRateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.isDemo) {
      res.status(403).json({
        error: 'Demo accounts cannot verify email ownership.',
      });
      return;
    }
    if (req.user.emailVerified) {
      res.json({
        verified: true,
        user: sanitizeUser(req.user),
      });
      return;
    }

    const { code } = req.body as { code?: string };
    const cleanCode = typeof code === 'string' ? code.trim() : '';
    if (!/^\d{6}$/.test(cleanCode)) {
      res.status(400).json({ error: 'Please enter the 6-digit verification code sent to your email.' });
      return;
    }

    const storedHash = req.user.emailVerificationTokenHash;
    const expiresAt = req.user.emailVerificationExpiresAt;
    if (!storedHash || !expiresAt) {
      res.status(400).json({
        error: 'No active verification code found. Request a new verification email first.',
      });
      return;
    }
    if (Date.parse(expiresAt) < Date.now()) {
      res.status(400).json({
        error: 'Verification code has expired. Request a new code and try again.',
      });
      return;
    }

    const submittedBuf = Buffer.from(hashVerificationCode(cleanCode), 'utf8');
    const storedBuf = Buffer.from(storedHash, 'utf8');
    if (
      submittedBuf.length !== storedBuf.length ||
      !crypto.timingSafeEqual(submittedBuf, storedBuf)
    ) {
      res.status(400).json({ error: 'Invalid verification code.' });
      return;
    }

    const updated = await store.updateUser(req.user.id, {
      emailVerified: true,
      emailVerificationTokenHash: null,
      emailVerificationExpiresAt: null,
    });

    res.json({
      verified: true,
      message: `Email ${req.user.email} verified successfully.`,
      user: updated ? sanitizeUser(updated) : sanitizeUser(req.user),
    });
  }),
);

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  res.json({ user: sanitizeUser(req.user) });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

export default router;
