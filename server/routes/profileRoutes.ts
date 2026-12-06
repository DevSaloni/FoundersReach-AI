import { Router } from 'express';
import multer from 'multer';
import { type AuthenticatedRequest, requireAuth, sanitizeUser } from '../middleware/auth.ts';
import { sanitizeStringArray, asyncHandler } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import {
  extractResumeTextWithFallback,
  extractStructuredProfileFromText,
  ResumeExtractionError,
} from '../services/resumeParser.ts';
import { store } from '../services/store.ts';
import type { ExperienceItem, ProjectItem, UserPreferences, UserProfile } from '../types.ts';

const router = Router();

const resumeParseLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyPrefix: 'resume-parse',
  message: 'Too many resume parse requests. Please wait a few minutes before uploading again.',
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      cb(new Error('Unsupported file type. Only PDF files (.pdf) are supported for resume upload.'));
      return;
    }
    cb(null, true);
  },
});

router.get('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  res.json({
    profile: req.user.profile,
    preferences: req.user.preferences,
  });
});

router.post('/resume/parse', requireAuth, resumeParseLimiter, (req: AuthenticatedRequest, res) => {
  const wantsStream =
    req.query.stream === 'true' ||
    (typeof req.headers.accept === 'string' && req.headers.accept.includes('application/x-ndjson'));

  upload.single('resume')(req, res, async (uploadErr) => {
    if (uploadErr) {
      let message = uploadErr instanceof Error ? uploadErr.message : 'File upload failed.';
      if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
        message = 'File exceeds the 5 MB maximum upload size.';
      }
      res.status(400).json({ error: message });
      return;
    }

    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: 'Please select a PDF resume file to upload.' });
      return;
    }

    const writeStreamLine = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    if (wantsStream) {
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      writeStreamLine({
        type: 'progress',
        stage: 'pdf_text',
        percent: 12,
        message: 'PDF uploaded. Checking selectable text with PDF.js...',
      });
    }

    try {
      const extraction = await extractResumeTextWithFallback(req.file.buffer, (progress) => {
        if (wantsStream) {
          writeStreamLine({ type: 'progress', ...progress });
        }
      });

      const extracted = extractStructuredProfileFromText(extraction.text, req.file.originalname);
      const warnings = [
        ...extraction.warnings,
        !extracted.fullName ? 'Full name was not clearly detected — please verify in review.' : null,
        !extracted.email ? 'Email address was not found in PDF — please verify in review.' : null,
        extracted.programmingLanguages.length === 0 && extracted.frameworks.length === 0
          ? 'No standard tech keywords matched automatically — please add your skills manually.'
          : null,
      ].filter((w): w is string => Boolean(w));

      const responsePayload = {
        rawText: extraction.text,
        extracted,
        warnings,
        extractionMethod: extraction.extractionMethod,
        ocrUsed: extraction.ocrUsed,
        totalPages: extraction.totalPages,
        pagesProcessed: extraction.pagesProcessed,
        ocrPagesCount: extraction.ocrPagesCount,
      };

      if (wantsStream) {
        writeStreamLine({ type: 'result', data: responsePayload });
        res.end();
      } else {
        res.json(responsePayload);
      }
    } catch (err) {
      const status = err instanceof ResumeExtractionError ? err.status : 422;
      const msg = err instanceof Error ? err.message : 'Failed to extract text from PDF file.';
      if (wantsStream) {
        writeStreamLine({ type: 'error', status, error: msg });
        res.end();
      } else {
        res.status(status).json({ error: msg });
      }
    }
  });
});

router.post('/resume/parse-text', requireAuth, (req: AuthenticatedRequest, res) => {
  const { rawText, fileName } = req.body as { rawText?: string; fileName?: string };
  if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 20) {
    res.status(400).json({ error: 'Please provide resume text (at least 20 characters).' });
    return;
  }
  const extracted = extractStructuredProfileFromText(rawText.trim(), fileName || 'Pasted_Resume.txt');
  res.json({ rawText: rawText.trim(), extracted, warnings: [] });
});

router.put('/profile', requireAuth, asyncHandler(async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { profile, preferences } = req.body as {
    profile?: Partial<UserProfile>;
    preferences?: Partial<UserPreferences>;
  };

  const existingProfile = req.user.profile;
  const existingPrefs = req.user.preferences;

  const sanitizeExperience = (arr: unknown): ExperienceItem[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((x) => ({
        role: typeof x.role === 'string' ? x.role.trim() : '',
        company: typeof x.company === 'string' ? x.company.trim() : '',
        duration: typeof x.duration === 'string' ? x.duration.trim() : '',
        description: typeof x.description === 'string' ? x.description.trim() : '',
      }))
      .filter((x) => x.role || x.company || x.description);
  };

  const sanitizeProjects = (arr: unknown): ProjectItem[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((x) => ({
        title: typeof x.title === 'string' ? x.title.trim() : '',
        description: typeof x.description === 'string' ? x.description.trim() : '',
        technologies: sanitizeStringArray(x.technologies, 15),
      }))
      .filter((x) => x.title || x.description);
  };

  const updatedProfile: UserProfile = profile
    ? {
        fullName:
          typeof profile.fullName === 'string' ? profile.fullName.trim() : existingProfile.fullName,
        email: typeof profile.email === 'string' ? profile.email.trim() : existingProfile.email,
        education:
          typeof profile.education === 'string'
            ? profile.education.trim()
            : existingProfile.education,
        degree: typeof profile.degree === 'string' ? profile.degree.trim() : existingProfile.degree,
        skills: profile.skills ? sanitizeStringArray(profile.skills) : existingProfile.skills,
        programmingLanguages: profile.programmingLanguages
          ? sanitizeStringArray(profile.programmingLanguages)
          : existingProfile.programmingLanguages,
        frameworks: profile.frameworks
          ? sanitizeStringArray(profile.frameworks)
          : existingProfile.frameworks,
        databases: profile.databases
          ? sanitizeStringArray(profile.databases)
          : existingProfile.databases,
        workExperience: profile.workExperience
          ? sanitizeExperience(profile.workExperience)
          : existingProfile.workExperience,
        internships: profile.internships
          ? sanitizeExperience(profile.internships)
          : existingProfile.internships,
        projects: profile.projects
          ? sanitizeProjects(profile.projects)
          : existingProfile.projects,
        careerInterests: profile.careerInterests
          ? sanitizeStringArray(profile.careerInterests)
          : existingProfile.careerInterests,
        resumeFileName:
          profile.resumeFileName !== undefined
            ? profile.resumeFileName
            : existingProfile.resumeFileName,
        resumeRawText:
          typeof profile.resumeRawText === 'string'
            ? profile.resumeRawText
            : existingProfile.resumeRawText,
        resumeExtractedAt:
          profile.resumeExtractedAt !== undefined
            ? profile.resumeExtractedAt
            : existingProfile.resumeExtractedAt,
      }
    : existingProfile;

  const validWorkModes = ['Remote', 'Onsite', 'Hybrid', 'Any'] as const;
  const workMode =
    preferences?.workMode && validWorkModes.includes(preferences.workMode)
      ? preferences.workMode
      : existingPrefs.workMode;

  const updatedPreferences: UserPreferences = preferences
    ? {
        preferredRoles: preferences.preferredRoles
          ? sanitizeStringArray(preferences.preferredRoles)
          : existingPrefs.preferredRoles,
        preferredLocations: preferences.preferredLocations
          ? sanitizeStringArray(preferences.preferredLocations)
          : existingPrefs.preferredLocations,
        preferredIndustries: preferences.preferredIndustries
          ? sanitizeStringArray(preferences.preferredIndustries)
          : existingPrefs.preferredIndustries,
        startupStages: preferences.startupStages
          ? sanitizeStringArray(preferences.startupStages)
          : existingPrefs.startupStages,
        workMode,
      }
    : existingPrefs;

  const updated = await store.updateUser(req.user.id, {
    name: updatedProfile.fullName || req.user.name,
    profile: updatedProfile,
    preferences: updatedPreferences,
  });

  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  res.json({ user: sanitizeUser(updated) });
}));

export default router;
