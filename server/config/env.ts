import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config({ override: true });

const cleanEnv = (value: string | undefined): string => {
  const trimmed = (value || '').trim().replace(/^['"]|['"]$/g, '');
  if (!trimmed) return '';
  if (/^MY_[A-Z0-9_]+$/i.test(trimmed) || /^<[^>]+>$/.test(trimmed)) return '';
  return trimmed;
};

const parseWeight = (value: string | undefined, fallback: number): number => {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
};

const parseOriginList = (...rawValues: Array<string | undefined>): string[] => {
  const origins = new Set<string>();
  for (const raw of rawValues) {
    const cleaned = cleanEnv(raw);
    if (!cleaned) continue;
    for (const part of cleaned.split(',')) {
      const candidate = part.trim().replace(/\/+$/, '');
      if (!candidate) continue;
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          origins.add(parsed.origin);
        }
      } catch {
        // Ignore malformed origin values
      }
    }
  }
  return Array.from(origins);
};

const rawWeights = {
  skills: parseWeight(process.env.MATCH_WEIGHT_SKILLS, 40),
  industry: parseWeight(process.env.MATCH_WEIGHT_INDUSTRY, 25),
  location: parseWeight(process.env.MATCH_WEIGHT_LOCATION, 15),
  role: parseWeight(process.env.MATCH_WEIGHT_ROLE, 10),
  stage: parseWeight(process.env.MATCH_WEIGHT_STAGE, 10),
};

const weightSum =
  rawWeights.skills +
  rawWeights.industry +
  rawWeights.location +
  rawWeights.role +
  rawWeights.stage;

const nodeEnv = process.env.NODE_ENV || 'development';
const configuredAuthSecret = cleanEnv(process.env.AUTH_SECRET);

if (nodeEnv === 'production' && !configuredAuthSecret) {
  throw new Error(
    '[env] AUTH_SECRET environment variable is required in production so user sessions remain valid across restarts.',
  );
}

export const EXPECTED_MONGO_DB_NAME = 'foundersReach';

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv,
  mongodbUri: cleanEnv(process.env.MONGODB_URI),
  mongodbDbName: EXPECTED_MONGO_DB_NAME,
  authSecret: configuredAuthSecret || crypto.randomBytes(32).toString('hex'),
  authSecretConfigured: Boolean(configuredAuthSecret),
  corsOrigins: parseOriginList(
    'https://foundersreach-app.vercel.app',
    process.env.CORS_ORIGIN,
    process.env.FRONTEND_URL,
    process.env.APP_URL,
  ),
  geminiApiKey: cleanEnv(process.env.GEMINI_API_KEY),
  ollamaUrl: cleanEnv(process.env.OLLAMA_URL),
  ollamaModel: cleanEnv(process.env.OLLAMA_MODEL) || 'llama3.2',
  brevoApiKey: cleanEnv(process.env.BREVO_API_KEY),
  brevoSenderEmail: cleanEnv(process.env.BREVO_SENDER_EMAIL),
  smtp: {
    host: cleanEnv(process.env.SMTP_HOST),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: cleanEnv(process.env.SMTP_USER),
    pass: cleanEnv(process.env.SMTP_PASS),
    from: cleanEnv(process.env.SMTP_FROM),
  },
  matchWeights:
    weightSum > 0
      ? {
          skills: Math.round((rawWeights.skills / weightSum) * 100),
          industry: Math.round((rawWeights.industry / weightSum) * 100),
          location: Math.round((rawWeights.location / weightSum) * 100),
          role: Math.round((rawWeights.role / weightSum) * 100),
          stage: Math.round((rawWeights.stage / weightSum) * 100),
        }
      : { skills: 40, industry: 25, location: 15, role: 10, stage: 10 },
};

export const isBrevoApiConfigured = (): boolean => Boolean(env.brevoApiKey);

export const isSmtpConfigured = (): boolean =>
  Boolean(env.brevoApiKey || (env.smtp.host && env.smtp.user && env.smtp.pass));
