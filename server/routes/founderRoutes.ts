import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.ts';
import { asyncHandler, isValidHttpUrl, sanitizeHttpUrl } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { isValidEmailSyntax, verifyEmailAddress } from '../services/emailValidator.ts';
import { calculateStartupMatch } from '../services/matchingEngine.ts';
import { store } from '../services/store.ts';
import type { FounderRecord, VerificationStatus } from '../types.ts';

const router = Router();

const emailVerifyRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'dns-verify',
  message: 'Too many DNS email verification checks. Please wait a minute and try again.',
});

router.use(requireAuth);

function isVisibleToUser(
  record: { dataOrigin: string; createdByUserId?: string | null },
  userId: string,
): boolean {
  if (record.dataOrigin !== 'user_added') return true;
  return !record.createdByUserId || record.createdByUserId === userId;
}

router.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const {
      search = '',
      industry = '',
      location = '',
      stage = '',
      role = '',
      companyType = '',
      savedOnly = '',
      sort = 'match',
      page = '1',
      limit = '50',
      recordSearch = '',
    } = req.query as Record<string, string>;

    const [allStartups, allFounders, savedList] = await Promise.all([
      store.listStartups(),
      store.listFounders(),
      store.listSavedFounders(req.user.id),
    ]);

    const startups = allStartups.filter((s) => isVisibleToUser(s, req.user!.id));
    const founders = allFounders.filter((f) => isVisibleToUser(f, req.user!.id));

    const startupMap = new Map(startups.map((s) => [s.id, s]));
    const savedSet = new Set(savedList.map((s) => s.founderId));
    const q = search.trim().toLowerCase();

    if (recordSearch === 'true' && (q || industry || location || stage || role || companyType)) {
      await store.addSearchHistory({
        id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId: req.user.id,
        query: search.trim(),
        filters: {
          ...(industry ? { industry } : {}),
          ...(location ? { location } : {}),
          ...(stage ? { stage } : {}),
          ...(role ? { role } : {}),
          ...(companyType ? { companyType } : {}),
        },
        createdAt: new Date().toISOString(),
      });
    }

    const items = founders
      .map((founder) => {
        const startup = startupMap.get(founder.companyId);
        if (!startup) return null;
        const match = calculateStartupMatch(req.user!.profile, req.user!.preferences, startup, founder);
        return {
          founder,
          startup,
          match,
          isSaved: savedSet.has(founder.id),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .filter((item) => {
        const { founder, startup, isSaved } = item;
        if (savedOnly === 'true' && !isSaved) return false;
        if (industry && startup.industry.toLowerCase() !== industry.toLowerCase()) return false;
        if (location && startup.location.toLowerCase() !== location.toLowerCase()) return false;
        if (stage && startup.startupStage.toLowerCase() !== stage.toLowerCase()) return false;
        if (companyType && startup.companyType.toLowerCase() !== companyType.toLowerCase())
          return false;
        if (role) {
          const roleLower = role.toLowerCase();
          const hasRole = startup.hiringRoles.some((r) => r.toLowerCase().includes(roleLower));
          if (!hasRole) return false;
        }
        if (q) {
          const haystack = [
            founder.name,
            founder.role,
            startup.name,
            startup.description,
            startup.industry,
            startup.location,
            ...startup.technologies,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });

    items.sort((a, b) => {
      if (sort === 'startup') return a.startup.name.localeCompare(b.startup.name);
      if (sort === 'location') return a.startup.location.localeCompare(b.startup.location);
      return b.match.overallScore - a.match.overallScore;
    });

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));
    const start = (pageNum - 1) * limitNum;
    const paginated = items.slice(start, start + limitNum);

    const facets = {
      industries: Array.from(new Set(startups.map((s) => s.industry))).sort(),
      locations: Array.from(new Set(startups.map((s) => s.location))).sort(),
      stages: Array.from(new Set(startups.map((s) => s.startupStage))),
      companyTypes: Array.from(new Set(startups.map((s) => s.companyType))).sort(),
      roles: Array.from(new Set(startups.flatMap((s) => s.hiringRoles))).sort(),
    };

    res.json({
      items: paginated,
      total: items.length,
      page: pageNum,
      limit: limitNum,
      facets,
    });
  }),
);

router.get(
  '/saved',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const saved = await store.listSavedFounders(req.user.id);
    res.json({ saved });
  }),
);

router.post(
  '/saved/toggle',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const { founderId } = req.body as { founderId?: string };
    if (!founderId) {
      res.status(400).json({ error: 'founderId is required.' });
      return;
    }
    const founder = await store.findFounderById(founderId);
    if (!founder || !isVisibleToUser(founder, req.user.id)) {
      res.status(404).json({ error: 'Founder not found.' });
      return;
    }
    const result = await store.toggleSavedFounder(req.user.id, founderId);
    res.json(result);
  }),
);

router.post(
  '/verify-email',
  emailVerifyRateLimiter,
  asyncHandler(async (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'Please provide an email address to check.' });
      return;
    }
    const result = await verifyEmailAddress(email);
    res.json(result);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const founder = await store.findFounderById(req.params.id);
    if (!founder || !isVisibleToUser(founder, req.user.id)) {
      res.status(404).json({ error: 'Founder not found.' });
      return;
    }

    const startup = await store.findStartupById(founder.companyId);
    if (!startup || !isVisibleToUser(startup, req.user.id)) {
      res.status(404).json({ error: 'Associated startup not found.' });
      return;
    }

    const [savedList, outreachList, allFounders] = await Promise.all([
      store.listSavedFounders(req.user.id),
      store.listOutreachByUser(req.user.id),
      store.listFounders(),
    ]);

    const match = calculateStartupMatch(req.user.profile, req.user.preferences, startup, founder);
    const isSaved = savedList.some((s) => s.founderId === founder.id);
    const outreach = outreachList.filter((o) => o.founderId === founder.id);
    const coFounders = allFounders.filter(
      (f) => f.companyId === startup.id && f.id !== founder.id && isVisibleToUser(f, req.user!.id),
    );

    res.json({
      founder,
      startup,
      match,
      isSaved,
      outreach,
      coFounders,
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
    if (req.user.isDemo) {
      res.status(403).json({
        error:
          'Demo accounts cannot add founders to the catalog. Create your own account to add custom founders.',
      });
      return;
    }

    const body = req.body as Partial<FounderRecord>;
    if (!body.companyId || !body.name || !body.name.trim()) {
      res.status(400).json({ error: 'companyId and founder name are required.' });
      return;
    }
    const startup = await store.findStartupById(body.companyId);
    if (!startup || !isVisibleToUser(startup, req.user.id)) {
      res.status(404).json({ error: 'Startup not found.' });
      return;
    }
    if (startup.dataOrigin !== 'user_added') {
      res.status(403).json({
        error:
          'Curated sourced startups cannot be modified by adding records. Add your own user_added startup first.',
      });
      return;
    }

    const duplicate = await store.findFounderByCompanyAndName(startup.id, body.name);
    if (duplicate) {
      res.status(409).json({
        error: `Founder "${duplicate.name}" is already recorded for ${startup.name}.`,
      });
      return;
    }

    const rawLinkedin = typeof body.linkedinUrl === 'string' ? body.linkedinUrl.trim() : '';
    if (rawLinkedin && !isValidHttpUrl(rawLinkedin)) {
      res.status(400).json({ error: 'LinkedIn URL must start with http:// or https://.' });
      return;
    }

    const rawEmailSource = typeof body.emailSource === 'string' ? body.emailSource.trim() : '';
    if (rawEmailSource && !isValidHttpUrl(rawEmailSource)) {
      res.status(400).json({ error: 'Email source must be a valid http:// or https:// URL.' });
      return;
    }

    const email =
      typeof body.publicEmail === 'string' && body.publicEmail.trim()
        ? body.publicEmail.trim().toLowerCase()
        : null;
    if (email && !isValidEmailSyntax(email)) {
      res.status(400).json({ error: 'Public email syntax is invalid.' });
      return;
    }

    const founder = await store.createFounder({
      id: `fnd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      companyId: startup.id,
      name: body.name.trim(),
      role: typeof body.role === 'string' && body.role.trim() ? body.role.trim() : 'Founder',
      background:
        typeof body.background === 'string' && body.background.trim()
          ? body.background.trim()
          : null,
      experience:
        typeof body.experience === 'string' && body.experience.trim()
          ? body.experience.trim()
          : null,
      linkedinUrl: rawLinkedin ? sanitizeHttpUrl(rawLinkedin) : null,
      publicEmail: email,
      emailSource: rawEmailSource ? sanitizeHttpUrl(rawEmailSource) : null,
      verificationStatus: 'not_checked',
      verificationNote: null,
      verificationCheckedAt: null,
      sourceUrls: startup.sourceUrls,
      dataOrigin: 'user_added',
      createdByUserId: req.user.id,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({ founder });
  }),
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (req.user.isDemo) {
      res.status(403).json({
        error: 'Demo accounts cannot modify founder records.',
      });
      return;
    }

    const existing = await store.findFounderById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Founder not found.' });
      return;
    }
    if (existing.dataOrigin !== 'user_added') {
      res.status(403).json({
        error:
          'Curated sourced founder records are protected and read-only to preserve data integrity.',
      });
      return;
    }
    if (existing.createdByUserId && existing.createdByUserId !== req.user.id) {
      res.status(403).json({ error: 'You do not have permission to edit this founder record.' });
      return;
    }

    const body = req.body as Partial<FounderRecord>;

    if (
      body.linkedinUrl !== undefined &&
      typeof body.linkedinUrl === 'string' &&
      body.linkedinUrl.trim()
    ) {
      if (!isValidHttpUrl(body.linkedinUrl)) {
        res.status(400).json({ error: 'LinkedIn URL must start with http:// or https://.' });
        return;
      }
    }

    if (
      body.emailSource !== undefined &&
      typeof body.emailSource === 'string' &&
      body.emailSource.trim()
    ) {
      if (!isValidHttpUrl(body.emailSource)) {
        res.status(400).json({ error: 'Email source must be a valid http:// or https:// URL.' });
        return;
      }
    }

    let publicEmail = existing.publicEmail;
    let verificationStatus = existing.verificationStatus;

    if (body.publicEmail !== undefined) {
      const trimmed =
        typeof body.publicEmail === 'string' ? body.publicEmail.trim().toLowerCase() : '';
      if (!trimmed) {
        publicEmail = null;
        verificationStatus = 'not_checked';
      } else if (!isValidEmailSyntax(trimmed)) {
        res.status(400).json({ error: 'Entered email address has invalid syntax.' });
        return;
      } else {
        publicEmail = trimmed;
        if (trimmed !== existing.publicEmail) {
          verificationStatus = 'not_checked';
        }
      }
    }

    const allowedManualStatuses: VerificationStatus[] = [
      'not_checked',
      'manually_verified',
      'unknown',
    ];
    if (body.verificationStatus && allowedManualStatuses.includes(body.verificationStatus)) {
      verificationStatus = body.verificationStatus;
    }

    const updated = await store.updateFounder(existing.id, {
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      role: typeof body.role === 'string' && body.role.trim() ? body.role.trim() : existing.role,
      background:
        body.background !== undefined
          ? (typeof body.background === 'string' && body.background.trim()) || null
          : existing.background,
      experience:
        body.experience !== undefined
          ? (typeof body.experience === 'string' && body.experience.trim()) || null
          : existing.experience,
      linkedinUrl:
        body.linkedinUrl !== undefined
          ? typeof body.linkedinUrl === 'string' && body.linkedinUrl.trim()
            ? sanitizeHttpUrl(body.linkedinUrl)
            : null
          : existing.linkedinUrl,
      publicEmail,
      emailSource:
        body.emailSource !== undefined
          ? typeof body.emailSource === 'string' && body.emailSource.trim()
            ? sanitizeHttpUrl(body.emailSource)
            : null
          : existing.emailSource,
      verificationStatus,
    });

    res.json({ founder: updated });
  }),
);

router.post(
  '/:id/verify-email',
  emailVerifyRateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (req.user.isDemo) {
      res.status(403).json({
        error:
          'Demo accounts cannot modify founder records. Use the standalone Email Research checker instead.',
      });
      return;
    }

    const founder = await store.findFounderById(req.params.id);
    if (!founder) {
      res.status(404).json({ error: 'Founder not found.' });
      return;
    }
    if (founder.dataOrigin !== 'user_added') {
      res.status(403).json({
        error:
          'Curated sourced founder records are read-only. Use Email Research to run DNS MX checks on any domain.',
      });
      return;
    }
    if (founder.createdByUserId && founder.createdByUserId !== req.user.id) {
      res.status(403).json({ error: 'You do not have permission to modify this founder record.' });
      return;
    }

    const { email, emailSource } = req.body as { email?: string; emailSource?: string };
    const targetEmail = (email || founder.publicEmail || '').trim().toLowerCase();

    if (!targetEmail) {
      res
        .status(400)
        .json({ error: 'Enter an email address or save one on the founder record before checking.' });
      return;
    }

    if (typeof emailSource === 'string' && emailSource.trim() && !isValidHttpUrl(emailSource)) {
      res.status(400).json({ error: 'Email source must be a valid http:// or https:// URL.' });
      return;
    }

    const result = await verifyEmailAddress(targetEmail);
    const updated = await store.updateFounder(founder.id, {
      publicEmail: result.syntaxValid ? targetEmail : founder.publicEmail,
      emailSource:
        typeof emailSource === 'string' && emailSource.trim()
          ? sanitizeHttpUrl(emailSource)
          : founder.emailSource,
      verificationStatus: result.status,
      verificationNote: result.note,
      verificationCheckedAt: result.checkedAt,
    });

    res.json({
      verification: result,
      founder: updated,
    });
  }),
);

export default router;
