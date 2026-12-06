export type VerificationStatus =
  | 'not_checked'
  | 'invalid_syntax'
  | 'domain_unavailable'
  | 'mx_record_found'
  | 'manually_verified'
  | 'unknown';

export type OutreachStatus =
  | 'draft'
  | 'ready_to_send'
  | 'test_sent'
  | 'sent'
  | 'replied'
  | 'follow_up_required'
  | 'not_interested';

export type EmailPurpose =
  | 'internship'
  | 'fullstack'
  | 'frontend'
  | 'backend'
  | 'genai'
  | 'networking';

export type DataOrigin = 'sourced' | 'sample' | 'user_added';

export interface ProjectItem {
  title: string;
  description: string;
  technologies: string[];
}

export interface ExperienceItem {
  role: string;
  company: string;
  duration: string;
  description: string;
}

export interface UserProfile {
  fullName: string;
  email: string;
  education: string;
  degree: string;
  skills: string[];
  programmingLanguages: string[];
  frameworks: string[];
  databases: string[];
  workExperience: ExperienceItem[];
  internships: ExperienceItem[];
  projects: ProjectItem[];
  careerInterests: string[];
  resumeFileName: string | null;
  resumeRawText: string;
  resumeExtractedAt: string | null;
}

export interface UserPreferences {
  preferredRoles: string[];
  preferredLocations: string[];
  preferredIndustries: string[];
  startupStages: string[];
  workMode: 'Remote' | 'Onsite' | 'Hybrid' | 'Any';
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  isDemo: boolean;
  emailVerified: boolean;
  emailVerificationTokenHash?: string | null;
  emailVerificationExpiresAt?: string | null;
  emailVerificationSentAt?: string | null;
  profile: UserProfile;
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface StartupRecord {
  id: string;
  name: string;
  website: string;
  description: string;
  industry: string;
  location: string;
  startupStage: string;
  companyType: string;
  technologies: string[];
  hiringRoles: string[];
  sourceUrls: string[];
  dataOrigin: DataOrigin;
  createdByUserId?: string | null;
  lastVerifiedAt: string | null;
  createdAt: string;
}

export interface FounderRecord {
  id: string;
  companyId: string;
  name: string;
  role: string;
  background: string | null;
  experience: string | null;
  linkedinUrl: string | null;
  publicEmail: string | null;
  emailSource: string | null;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  verificationCheckedAt: string | null;
  sourceUrls: string[];
  dataOrigin: DataOrigin;
  createdByUserId?: string | null;
  createdAt: string;
}

export interface MatchFactorScores {
  skills: number;
  industry: number;
  location: number;
  role: number;
  stage: number;
}

export interface MatchResult {
  overallScore: number;
  factors: MatchFactorScores;
  weightsUsed: MatchFactorScores;
  matchingSkills: string[];
  missingSkills: string[];
  missingFieldNotes: string[];
  explanation: string;
  reasons: string[];
}

export interface OutreachRecord {
  id: string;
  userId: string;
  founderId: string;
  startupId: string;
  purpose: EmailPurpose;
  subject: string;
  body: string;
  status: OutreachStatus;
  followUpDate: string | null;
  lastTestSentTo: string | null;
  lastTestSentAt: string | null;
  sendMode: 'demo' | 'smtp' | null;
  generationProvider: 'template' | 'gemini' | 'ollama';
  createdAt: string;
  updatedAt: string;
}

export interface SavedFounderRecord {
  id: string;
  userId: string;
  founderId: string;
  savedAt: string;
}

export interface SearchHistoryRecord {
  id: string;
  userId: string;
  query: string;
  filters: {
    industry?: string;
    location?: string;
    stage?: string;
    role?: string;
    companyType?: string;
  };
  createdAt: string;
}
