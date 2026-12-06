import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { calculateStartupMatch } from '../services/matchingEngine.ts';
import { store } from '../services/store.ts';

const router = Router();

router.use(requireAuth);

function computeProfileCompletion(user: NonNullable<AuthenticatedRequest['user']>) {
  const checks = [
    { label: 'Full name', done: Boolean(user.profile.fullName.trim()) },
    { label: 'Contact email', done: Boolean(user.profile.email.trim()) },
    { label: 'Education / Degree', done: Boolean(user.profile.education.trim() || user.profile.degree.trim()) },
    {
      label: 'Technical skills',
      done:
        user.profile.skills.length +
          user.profile.programmingLanguages.length +
          user.profile.frameworks.length >
        0,
    },
    { label: 'Projects or experience', done: user.profile.projects.length + user.profile.internships.length + user.profile.workExperience.length > 0 },
    {
      label: 'Target roles & locations',
      done: user.preferences.preferredRoles.length > 0 && user.preferences.preferredLocations.length > 0,
    },
  ];
  const completedCount = checks.filter((c) => c.done).length;
  const percentage = Math.round((completedCount / checks.length) * 100);
  return { percentage, checks };
}

router.get(
  '/summary',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const [allStartups, allFounders, outreachList, savedList, searchHistory] = await Promise.all([
      store.listStartups(),
      store.listFounders(),
      store.listOutreachByUser(req.user.id),
      store.listSavedFounders(req.user.id),
      store.listSearchHistory(req.user.id),
    ]);

    const startups = allStartups.filter(
      (s) => s.dataOrigin !== 'user_added' || !s.createdByUserId || s.createdByUserId === req.user!.id,
    );
    const founders = allFounders.filter(
      (f) => f.dataOrigin !== 'user_added' || !f.createdByUserId || f.createdByUserId === req.user!.id,
    );

    const startupMap = new Map(startups.map((s) => [s.id, s]));
    const founderMap = new Map(founders.map((f) => [f.id, f]));
    const savedSet = new Set(savedList.map((s) => s.founderId));

    const rankedFounders = founders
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
      .sort((a, b) => b.match.overallScore - a.match.overallScore);

    const relevantFoundersCount = rankedFounders.filter((r) => r.match.overallScore >= 50).length;

    // Deduplicate top matching startups by company
    const seenStartups = new Set<string>();
    const topStartups = [];
    for (const item of rankedFounders) {
      if (!seenStartups.has(item.startup.id)) {
        seenStartups.add(item.startup.id);
        topStartups.push({
          startup: item.startup,
          leadFounder: item.founder,
          match: item.match,
        });
      }
      if (topStartups.length >= 5) break;
    }

    const draftEmails = outreachList.filter((o) => o.status === 'draft' || o.status === 'ready_to_send').length;
    const emailsSent = outreachList.filter((o) => o.status === 'sent' || o.status === 'test_sent' || o.status === 'replied').length;
    const followUpsPending = outreachList.filter(
      (o) => o.status === 'follow_up_required' || Boolean(o.followUpDate && o.status !== 'not_interested' && o.status !== 'replied'),
    ).length;

    const recentOutreach = outreachList.slice(0, 5).map((o) => ({
      ...o,
      founder: founderMap.get(o.founderId) || null,
      startup: startupMap.get(o.startupId) || null,
    }));

    res.json({
      profileCompletion: computeProfileCompletion(req.user),
      stats: {
        totalStartups: startups.length,
        relevantFounders: relevantFoundersCount,
        draftEmails,
        emailsSent,
        followUpsPending,
        savedFoundersCount: savedList.length,
      },
      recommendedFounders: rankedFounders.slice(0, 4),
      topStartups,
      recentOutreach,
      searchHistory: searchHistory.slice(0, 5),
    });
  }),
);

router.get(
  '/search-history',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const history = await store.listSearchHistory(req.user.id);
    res.json({ history });
  }),
);

export default router;
