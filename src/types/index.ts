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

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  isDemo: boolean;
  emailVerified: boolean;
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
  founders?: FounderRecord[];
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

export interface DiscoveryItem {
  founder: FounderRecord;
  startup: StartupRecord;
  match: MatchResult;
  isSaved: boolean;
}

export interface OutreachItem {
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
  founder: FounderRecord | null;
  startup: StartupRecord | null;
}

export interface DashboardSummary {
  profileCompletion: {
    percentage: number;
    checks: Array<{ label: string; done: boolean }>;
  };
  stats: {
    totalStartups: number;
    relevantFounders: number;
    draftEmails: number;
    emailsSent: number;
    followUpsPending: number;
    savedFoundersCount: number;
  };
  recommendedFounders: DiscoveryItem[];
  topStartups: Array<{
    startup: StartupRecord;
    leadFounder: FounderRecord;
    match: MatchResult;
  }>;
  recentOutreach: OutreachItem[];
  searchHistory: Array<{
    id: string;
    query: string;
    filters: Record<string, string>;
    createdAt: string;
  }>;
}

export interface SystemStatus {
  databaseMode: 'mongodb' | 'local-demo';
  databaseName: string | null;
  smtpConfigured: boolean;
  smtpVerified: boolean;
  smtpProvider: string | null;
  smtpStatusMessage: string;
  aiProviders: {
    deterministicTemplateAvailable: boolean;
    geminiConfigured: boolean;
    ollamaConfigured: boolean;
    ollamaModel: string | null;
  };
  demoAccountAvailable: boolean;
}

export interface EmailVerificationResult {
  email: string;
  syntaxValid: boolean;
  domain: string | null;
  mxRecords: Array<{ exchange: string; priority: number }>;
  status: VerificationStatus;
  note: string;
  checkedAt: string;
}
