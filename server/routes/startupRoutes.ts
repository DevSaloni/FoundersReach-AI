import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.ts';
import {
  asyncHandler,
  isValidHttpUrl,
  sanitizeHttpUrl,
  sanitizeStringArray,
} from '../middleware/errorHandler.ts';
import { exportStartupsToCsv, parseCsvRows } from '../services/csvService.ts';
import { isValidEmailSyntax } from '../services/emailValidator.ts';
import { store } from '../services/store.ts';
import type { FounderRecord, StartupRecord } from '../types.ts';

const router = Router();

router.use(requireAuth);

function isVisibleToUser(record: { dataOrigin: string; createdByUserId?: string | null }, userId: string): boolean {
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

    const { search = '', industry = '', location = '', stage = '', companyType = '' } =
      req.query as Record<string, string>;

    const [allStartups, allFounders] = await Promise.all([
      store.listStartups(),
      store.listFounders(),
    ]);

    const startups = allStartups.filter((s) => isVisibleToUser(s, req.user!.id));
    const founders = allFounders.filter((f) => isVisibleToUser(f, req.user!.id));
    const q = search.trim().toLowerCase();

    const filtered = startups.filter((s) => {
      if (industry && s.industry.toLowerCase() !== industry.toLowerCase()) return false;
      if (location && s.location.toLowerCase() !== location.toLowerCase()) return false;
      if (stage && s.startupStage.toLowerCase() !== stage.toLowerCase()) return false;
      if (companyType && s.companyType.toLowerCase() !== companyType.toLowerCase()) return false;
      if (q) {
        const companyFounders = founders.filter((f) => f.companyId === s.id);
        const haystack = [
          s.name,
          s.description,
          s.industry,
          s.location,
          ...s.technologies,
          ...companyFounders.map((f) => `${f.name} ${f.role}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const enriched = filtered.map((s) => ({
      ...s,
      founders: founders.filter((f) => f.companyId === s.id),
    }));

    res.json({
      startups: enriched,
      total: enriched.length,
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
          'Demo accounts cannot modify the startup database. Create your own account to add custom startups.',
      });
      return;
    }

    const body = req.body as Partial<StartupRecord> & {
      founderName?: string;
      founderRole?: string;
      founderLinkedinUrl?: string;
      founderPublicEmail?: string;
      emailSource?: string;
    };

    if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
      res.status(400).json({ error: 'Startup name is required.' });
      return;
    }
    if (!body.industry || typeof body.industry !== 'string' || !body.industry.trim()) {
      res.status(400).json({ error: 'Industry is required.' });
      return;
    }
    if (!body.location || typeof body.location !== 'string' || !body.location.trim()) {
      res.status(400).json({ error: 'Location is required.' });
      return;
    }

    const duplicate = await store.findStartupByName(body.name);
    if (duplicate) {
      res.status(409).json({ error: `A startup named "${duplicate.name}" already exists.` });
      return;
    }

    const rawWebsite = typeof body.website === 'string' ? body.website.trim() : '';
    if (rawWebsite && !isValidHttpUrl(rawWebsite)) {
      res.status(400).json({ error: 'Website URL must start with http:// or https://.' });
      return;
    }

    const rawSources = sanitizeStringArray(body.sourceUrls);
    for (const src of rawSources) {
      if (!isValidHttpUrl(src)) {
        res.status(400).json({
          error: `Invalid source URL "${src}". All source URLs must use http:// or https://.`,
        });
        return;
      }
    }
    const sourceUrls = rawSources.map((u) => sanitizeHttpUrl(u)).filter(Boolean);

    const rawFounderLinkedin =
      typeof body.founderLinkedinUrl === 'string' ? body.founderLinkedinUrl.trim() : '';
    if (rawFounderLinkedin && !isValidHttpUrl(rawFounderLinkedin)) {
      res.status(400).json({
        error: 'Founder LinkedIn URL must start with http:// or https://.',
      });
      return;
    }

    const rawEmailSource = typeof body.emailSource === 'string' ? body.emailSource.trim() : '';
    if (rawEmailSource && !isValidHttpUrl(rawEmailSource)) {
      res.status(400).json({
        error: 'Email source must be a valid http:// or https:// URL.',
      });
      return;
    }

    const rawFounderEmail =
      typeof body.founderPublicEmail === 'string' && body.founderPublicEmail.trim()
        ? body.founderPublicEmail.trim().toLowerCase()
        : null;
    if (rawFounderEmail && !isValidEmailSyntax(rawFounderEmail)) {
      res.status(400).json({ error: 'Entered founder public email has invalid syntax.' });
      return;
    }

    const now = new Date().toISOString();
    const startupId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const startup: StartupRecord = {
      id: startupId,
      name: body.name.trim(),
      website: rawWebsite ? sanitizeHttpUrl(rawWebsite) : '',
      description: typeof body.description === 'string' ? body.description.trim() : '',
      industry: body.industry.trim(),
      location: body.location.trim(),
      startupStage:
        typeof body.startupStage === 'string' && body.startupStage.trim()
          ? body.startupStage.trim()
          : 'Seed',
      companyType:
        typeof body.companyType === 'string' && body.companyType.trim()
          ? body.companyType.trim()
          : 'B2B SaaS',
      technologies: sanitizeStringArray(body.technologies),
      hiringRoles: sanitizeStringArray(body.hiringRoles),
      sourceUrls,
      dataOrigin: 'user_added',
      createdByUserId: req.user.id,
      lastVerifiedAt: sourceUrls.length > 0 ? now : null,
      createdAt: now,
    };

    await store.createStartup(startup);

    let createdFounder: FounderRecord | null = null;
    if (body.founderName && typeof body.founderName === 'string' && body.founderName.trim()) {
      createdFounder = await store.createFounder({
        id: `fnd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        companyId: startupId,
        name: body.founderName.trim(),
        role:
          typeof body.founderRole === 'string' && body.founderRole.trim()
            ? body.founderRole.trim()
            : 'Founder',
        background: null,
        experience: null,
        linkedinUrl: rawFounderLinkedin ? sanitizeHttpUrl(rawFounderLinkedin) : null,
        publicEmail: rawFounderEmail,
        emailSource: rawEmailSource ? sanitizeHttpUrl(rawEmailSource) : null,
        verificationStatus: 'not_checked',
        verificationNote: null,
        verificationCheckedAt: null,
        sourceUrls,
        dataOrigin: 'user_added',
        createdByUserId: req.user.id,
        createdAt: now,
      });
    }

    res.status(201).json({ startup, founder: createdFounder });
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
        error: 'Demo accounts cannot edit startup records.',
      });
      return;
    }

    const { id } = req.params;
    const existing = await store.findStartupById(id);
    if (!existing) {
      res.status(404).json({ error: 'Startup not found.' });
      return;
    }

    if (existing.dataOrigin !== 'user_added') {
      res.status(403).json({
        error:
          'Curated sourced startup records are protected and cannot be modified. You can add and edit your own user_added startup entries.',
      });
      return;
    }
    if (existing.createdByUserId && existing.createdByUserId !== req.user.id) {
      res.status(403).json({ error: 'You do not have permission to edit this startup record.' });
      return;
    }

    const body = req.body as Partial<StartupRecord>;

    if (body.website !== undefined && typeof body.website === 'string' && body.website.trim()) {
      if (!isValidHttpUrl(body.website)) {
        res.status(400).json({ error: 'Website URL must start with http:// or https://.' });
        return;
      }
    }

    if (body.sourceUrls !== undefined) {
      const rawSources = sanitizeStringArray(body.sourceUrls);
      for (const src of rawSources) {
        if (!isValidHttpUrl(src)) {
          res.status(400).json({
            error: `Invalid source URL "${src}". All source URLs must use http:// or https://.`,
          });
          return;
        }
      }
    }

    if (typeof body.name === 'string' && body.name.trim()) {
      const conflict = await store.findStartupByName(body.name);
      if (conflict && conflict.id !== existing.id) {
        res.status(409).json({ error: `Another startup named "${conflict.name}" already exists.` });
        return;
      }
    }

    const updated = await store.updateStartup(id, {
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      website:
        body.website !== undefined
          ? typeof body.website === 'string' && body.website.trim()
            ? sanitizeHttpUrl(body.website)
            : ''
          : existing.website,
      description:
        typeof body.description === 'string' ? body.description.trim() : existing.description,
      industry:
        typeof body.industry === 'string' && body.industry.trim()
          ? body.industry.trim()
          : existing.industry,
      location:
        typeof body.location === 'string' && body.location.trim()
          ? body.location.trim()
          : existing.location,
      startupStage:
        typeof body.startupStage === 'string' && body.startupStage.trim()
          ? body.startupStage.trim()
          : existing.startupStage,
      companyType:
        typeof body.companyType === 'string' && body.companyType.trim()
          ? body.companyType.trim()
          : existing.companyType,
      technologies: body.technologies
        ? sanitizeStringArray(body.technologies)
        : existing.technologies,
      hiringRoles: body.hiringRoles ? sanitizeStringArray(body.hiringRoles) : existing.hiringRoles,
      sourceUrls: body.sourceUrls
        ? sanitizeStringArray(body.sourceUrls)
            .map((u) => sanitizeHttpUrl(u))
            .filter(Boolean)
        : existing.sourceUrls,
    });

    res.json({ startup: updated });
  }),
);

router.get(
  '/export-csv',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const [allStartups, allFounders] = await Promise.all([
      store.listStartups(),
      store.listFounders(),
    ]);
    const startups = allStartups.filter((s) => isVisibleToUser(s, req.user!.id));
    const founders = allFounders.filter((f) => isVisibleToUser(f, req.user!.id));

    const csv = exportStartupsToCsv(startups, founders);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="foundersreach_startups.csv"');
    res.send(csv);
  }),
);

router.post(
  '/import-csv',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (req.user.isDemo) {
      res.status(403).json({
        error: 'Demo accounts cannot import startups into the database. Create your own account first.',
      });
      return;
    }

    const { csvContent } = req.body as { csvContent?: string };
    if (!csvContent || typeof csvContent !== 'string' || csvContent.trim().length < 10) {
      res
        .status(400)
        .json({ error: 'Please provide valid CSV content with headers and at least one row.' });
      return;
    }

    const rows = parseCsvRows(csvContent);
    if (rows.length === 0) {
      res.status(400).json({ error: 'No data rows found in CSV.' });
      return;
    }

    const existingStartups = await store.listStartups();
    const existingFounders = await store.listFounders();
    const now = new Date().toISOString();

    let startupsAdded = 0;
    let foundersAdded = 0;
    let skipped = 0;

    for (const row of rows) {
      const name = (row.name || '').trim();
      if (!name) {
        skipped += 1;
        continue;
      }

      let startup = existingStartups.find((s) => s.name.toLowerCase() === name.toLowerCase());
      if (!startup) {
        const splitPipe = (val: string | undefined) =>
          (val || '')
            .split('|')
            .map((x) => x.trim())
            .filter(Boolean);

        const sourceUrls = splitPipe(row.sourceUrls)
          .map((u) => sanitizeHttpUrl(u))
          .filter(Boolean);

        startup = await store.createStartup({
          id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name,
          website: sanitizeHttpUrl(row.website),
          description: (row.description || '').trim(),
          industry: (row.industry || 'SaaS').trim(),
          location: (row.location || 'Bengaluru').trim(),
          startupStage: (row.startupStage || 'Seed').trim(),
          companyType: (row.companyType || 'B2B SaaS').trim(),
          technologies: splitPipe(row.technologies),
          hiringRoles: splitPipe(row.hiringRoles),
          sourceUrls,
          dataOrigin: 'user_added',
          createdByUserId: req.user.id,
          lastVerifiedAt: sourceUrls.length > 0 ? now : null,
          createdAt: now,
        });
        existingStartups.push(startup);
        startupsAdded += 1;
      }

      const founderName = (row.founderName || '').trim();
      if (founderName) {
        const alreadyExists = existingFounders.some(
          (f) => f.companyId === startup.id && f.name.toLowerCase() === founderName.toLowerCase(),
        );
        const canAttachFounder =
          startup.dataOrigin === 'user_added' &&
          (!startup.createdByUserId || startup.createdByUserId === req.user.id);

        if (!alreadyExists && canAttachFounder) {
          const rawEmail = (row.founderPublicEmail || '').trim().toLowerCase();
          const validEmail = rawEmail && isValidEmailSyntax(rawEmail) ? rawEmail : null;
          const founder = await store.createFounder({
            id: `fnd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            companyId: startup.id,
            name: founderName,
            role: (row.founderRole || 'Founder').trim(),
            background: (row.founderBackground || '').trim() || null,
            experience: null,
            linkedinUrl: sanitizeHttpUrl(row.founderLinkedinUrl) || null,
            publicEmail: validEmail,
            emailSource: sanitizeHttpUrl(row.emailSource) || null,
            verificationStatus: 'not_checked',
            verificationNote: null,
            verificationCheckedAt: null,
            sourceUrls: startup.sourceUrls,
            dataOrigin: 'user_added',
            createdByUserId: req.user.id,
            createdAt: now,
          });
          existingFounders.push(founder);
          foundersAdded += 1;
        }
      }
    }

    res.json({
      startupsAdded,
      foundersAdded,
      skipped,
      totalRowsProcessed: rows.length,
    });
  }),
);

export default router;
