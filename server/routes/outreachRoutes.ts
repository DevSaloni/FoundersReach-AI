import { Router } from 'express';
import { isSmtpConfigured } from '../config/env.ts';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { generatePersonalizedEmail } from '../services/aiService.ts';
import { sendSafeTestEmail } from '../services/emailSender.ts';
import { isValidEmailSyntax } from '../services/emailValidator.ts';
import { calculateStartupMatch } from '../services/matchingEngine.ts';
import { store } from '../services/store.ts';
import type { EmailPurpose, OutreachRecord, OutreachStatus } from '../types.ts';

const router = Router();

const aiGenerateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'ai-generate',
  message: 'Too many email generation requests. Please wait a moment and try again.',
});

const VALID_PURPOSES: EmailPurpose[] = [
  'internship',
  'fullstack',
  'frontend',
  'backend',
  'genai',
  'networking',
];

const VALID_STATUSES: OutreachStatus[] = [
  'draft',
  'ready_to_send',
  'test_sent',
  'sent',
  'replied',
  'follow_up_required',
  'not_interested',
];

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const [records, founders, startups] = await Promise.all([
      store.listOutreachByUser(req.user.id),
      store.listFounders(),
      store.listStartups(),
    ]);

    const founderMap = new Map(founders.map((f) => [f.id, f]));
    const startupMap = new Map(startups.map((s) => [s.id, s]));

    const items = records.map((record) => ({
      ...record,
      founder: founderMap.get(record.founderId) || null,
      startup: startupMap.get(record.startupId) || null,
    }));

    res.json({
      outreach: items,
      smtpConfigured: isSmtpConfigured(),
    });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const record = await store.findOutreachById(req.params.id, req.user.id);
    if (!record) {
      res.status(404).json({ error: 'Outreach record not found.' });
      return;
    }

    const founder = await store.findFounderById(record.founderId);
    const startup = founder ? await store.findStartupById(founder.companyId) : null;
    const match =
      founder && startup
        ? calculateStartupMatch(req.user.profile, req.user.preferences, startup, founder)
        : null;

    res.json({
      outreach: {
        ...record,
        founder: founder || null,
        startup: startup || null,
      },
      match,
    });
  }),
);

router.post(
  '/generate',
  aiGenerateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { founderId, purpose = 'fullstack', provider = 'auto' } = req.body as {
      founderId?: string;
      purpose?: EmailPurpose;
      provider?: 'auto' | 'template' | 'gemini' | 'ollama';
    };

    if (!founderId) {
      res.status(400).json({ error: 'founderId is required.' });
      return;
    }

    const validPurpose: EmailPurpose = VALID_PURPOSES.includes(purpose) ? purpose : 'fullstack';
    const founder = await store.findFounderById(founderId);
    if (!founder) {
      res.status(404).json({ error: 'Founder not found.' });
      return;
    }

    const startup = await store.findStartupById(founder.companyId);
    if (!startup) {
      res.status(404).json({ error: 'Startup not found.' });
      return;
    }

    const match = calculateStartupMatch(req.user.profile, req.user.preferences, startup, founder);
    const generated = await generatePersonalizedEmail(
      req.user.profile,
      founder,
      startup,
      match,
      validPurpose,
      provider,
    );

    res.json({
      ...generated,
      founder,
      startup,
      match,
      purpose: validPurpose,
    });
  }),
);

router.post(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const {
      founderId,
      purpose = 'fullstack',
      subject,
      body,
      status = 'draft',
      followUpDate = null,
      generationProvider = 'template',
    } = req.body as {
      founderId?: string;
      purpose?: EmailPurpose;
      subject?: string;
      body?: string;
      status?: OutreachStatus;
      followUpDate?: string | null;
      generationProvider?: 'template' | 'gemini' | 'ollama';
    };

    if (!founderId) {
      res.status(400).json({ error: 'founderId is required.' });
      return;
    }
    if (!subject || !subject.trim()) {
      res.status(400).json({ error: 'Email subject is required.' });
      return;
    }
    if (!body || !body.trim()) {
      res.status(400).json({ error: 'Email body is required.' });
      return;
    }

    const founder = await store.findFounderById(founderId);
    if (!founder) {
      res.status(404).json({ error: 'Founder not found.' });
      return;
    }

    const safeStatus: OutreachStatus =
      status === 'test_sent' ? 'draft' : VALID_STATUSES.includes(status) ? status : 'draft';

    const now = new Date().toISOString();
    const record: OutreachRecord = {
      id: `out_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: req.user.id,
      founderId: founder.id,
      startupId: founder.companyId,
      purpose: VALID_PURPOSES.includes(purpose) ? purpose : 'fullstack',
      subject: subject.trim(),
      body: body.trim(),
      status: safeStatus,
      followUpDate: followUpDate ? String(followUpDate).trim() : null,
      lastTestSentTo: null,
      lastTestSentAt: null,
      sendMode: null,
      generationProvider,
      createdAt: now,
      updatedAt: now,
    };

    const created = await store.createOutreach(record);
    res.status(201).json({ outreach: created });
  }),
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const existing = await store.findOutreachById(req.params.id, req.user.id);
    if (!existing) {
      res.status(404).json({ error: 'Outreach record not found.' });
      return;
    }

    const { subject, body, status, followUpDate, purpose } = req.body as Partial<OutreachRecord>;

    const nextStatus =
      status && VALID_STATUSES.includes(status)
        ? status === 'test_sent' && existing.status !== 'test_sent'
          ? existing.status
          : status
        : existing.status;

    const updated = await store.updateOutreach(existing.id, req.user.id, {
      subject: typeof subject === 'string' && subject.trim() ? subject.trim() : existing.subject,
      body: typeof body === 'string' && body.trim() ? body.trim() : existing.body,
      status: nextStatus,
      purpose: purpose && VALID_PURPOSES.includes(purpose) ? purpose : existing.purpose,
      followUpDate:
        followUpDate !== undefined
          ? followUpDate
            ? String(followUpDate).trim()
            : null
          : existing.followUpDate,
    });

    res.json({ outreach: updated });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const deleted = await store.deleteOutreach(req.params.id, req.user.id);
    if (!deleted) {
      res.status(404).json({ error: 'Outreach record not found.' });
      return;
    }

    res.json({ ok: true });
  }),
);

router.post(
  '/:id/test-send',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // 1. Demo accounts are strictly blocked from test-sending
    if (req.user.isDemo) {
      res.status(403).json({
        error:
          'Demo accounts cannot send test emails. Please register your own account and verify your email address.',
      });
      return;
    }

    // 2. Account email must be verified
    if (!req.user.emailVerified) {
      res.status(403).json({
        error:
          'Your account email address must be verified before sending test emails. Verify your email in Profile Settings first.',
      });
      return;
    }

    const existing = await store.findOutreachById(req.params.id, req.user.id);
    if (!existing) {
      res.status(404).json({ error: 'Outreach record not found.' });
      return;
    }

    const { testRecipientEmail, confirmed, subject, body, followUpDate } = req.body as {
      testRecipientEmail?: string;
      confirmed?: boolean;
      subject?: string;
      body?: string;
      followUpDate?: string | null;
    };

    // 3. Explicit confirmation required
    if (!confirmed) {
      res.status(400).json({ error: 'Explicit user confirmation is required before sending a test email.' });
      return;
    }

    const accountEmail = req.user.email.trim().toLowerCase();
    const requestedRecipient =
      typeof testRecipientEmail === 'string' && testRecipientEmail.trim()
        ? testRecipientEmail.trim().toLowerCase()
        : accountEmail;

    if (!isValidEmailSyntax(requestedRecipient)) {
      res.status(400).json({ error: 'Please provide a valid recipient email address.' });
      return;
    }

    // 4. Safety Guard: Never send to real founders during assignment
    const allFounders = await store.listFounders();
    const isFounderEmail = allFounders.some(
      (f) => f.publicEmail && f.publicEmail.trim().toLowerCase() === requestedRecipient,
    );
    if (isFounderEmail) {
      res.status(403).json({
        error:
          'Safety guardrail: Live delivery to founder email addresses is disabled in this environment.',
      });
      return;
    }

    // 5. Security Guard: Reject any arbitrary recipient that does not match the user's own verified account email
    if (requestedRecipient !== accountEmail) {
      res.status(403).json({
        error: `Security restriction: Test emails may only be sent to your own verified account email (${accountEmail}). Arbitrary third-party addresses are rejected.`,
      });
      return;
    }

    // 6. Require real SMTP configuration and actual delivery before marking test_sent
    const finalSubject = typeof subject === 'string' && subject.trim() ? subject.trim() : existing.subject;
    const finalBody = typeof body === 'string' && body.trim() ? body.trim() : existing.body;

    const result = await sendSafeTestEmail({
      recipientEmail: accountEmail,
      subject: finalSubject,
      body: finalBody,
    });

    const updated = await store.updateOutreach(existing.id, req.user.id, {
      subject: finalSubject,
      body: finalBody,
      followUpDate:
        followUpDate !== undefined
          ? followUpDate
            ? String(followUpDate).trim()
            : null
          : existing.followUpDate,
      status: 'test_sent',
      lastTestSentTo: result.recipientEmail,
      lastTestSentAt: result.sentAt,
      sendMode: result.mode,
    });

    res.json({
      result,
      outreach: updated,
    });
  }),
);

export default router;
