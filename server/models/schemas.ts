import mongoose, { Schema } from 'mongoose';

const ExperienceSchema = new Schema(
  {
    role: { type: String, default: '' },
    company: { type: String, default: '' },
    duration: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false },
);

const ProjectSchema = new Schema(
  {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    technologies: { type: [String], default: [] },
  },
  { _id: false },
);

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true },
    isDemo: { type: Boolean, default: false },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, default: null },
    emailVerificationExpiresAt: { type: String, default: null },
    emailVerificationSentAt: { type: String, default: null },
    profile: {
      fullName: { type: String, default: '' },
      email: { type: String, default: '' },
      education: { type: String, default: '' },
      degree: { type: String, default: '' },
      skills: { type: [String], default: [] },
      programmingLanguages: { type: [String], default: [] },
      frameworks: { type: [String], default: [] },
      databases: { type: [String], default: [] },
      workExperience: { type: [ExperienceSchema], default: [] },
      internships: { type: [ExperienceSchema], default: [] },
      projects: { type: [ProjectSchema], default: [] },
      careerInterests: { type: [String], default: [] },
      resumeFileName: { type: String, default: null },
      resumeRawText: { type: String, default: '' },
      resumeExtractedAt: { type: String, default: null },
    },
    preferences: {
      preferredRoles: { type: [String], default: [] },
      preferredLocations: { type: [String], default: [] },
      preferredIndustries: { type: [String], default: [] },
      startupStages: { type: [String], default: [] },
      workMode: { type: String, default: 'Any' },
    },
  },
  { timestamps: true },
);

const StartupSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, index: true },
    normalizedName: { type: String, unique: true, sparse: true, index: true },
    website: { type: String, default: '' },
    description: { type: String, default: '' },
    industry: { type: String, required: true, index: true },
    location: { type: String, required: true, index: true },
    startupStage: { type: String, default: 'Seed', index: true },
    companyType: { type: String, default: 'B2B SaaS' },
    technologies: { type: [String], default: [] },
    hiringRoles: { type: [String], default: [] },
    sourceUrls: { type: [String], default: [] },
    dataOrigin: { type: String, enum: ['sourced', 'sample', 'user_added'], default: 'sourced' },
    createdByUserId: { type: String, default: null, index: true },
    lastVerifiedAt: { type: String, default: null },
  },
  { timestamps: true },
);

const FounderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    companyId: { type: String, required: true, index: true },
    name: { type: String, required: true, index: true },
    normalizedName: { type: String, index: true },
    role: { type: String, required: true },
    background: { type: String, default: null },
    experience: { type: String, default: null },
    linkedinUrl: { type: String, default: null },
    publicEmail: { type: String, default: null },
    emailSource: { type: String, default: null },
    verificationStatus: {
      type: String,
      enum: [
        'not_checked',
        'invalid_syntax',
        'domain_unavailable',
        'mx_record_found',
        'manually_verified',
        'unknown',
      ],
      default: 'not_checked',
    },
    verificationNote: { type: String, default: null },
    verificationCheckedAt: { type: String, default: null },
    sourceUrls: { type: [String], default: [] },
    dataOrigin: { type: String, enum: ['sourced', 'sample', 'user_added'], default: 'sourced' },
    createdByUserId: { type: String, default: null, index: true },
  },
  { timestamps: true },
);

FounderSchema.index({ companyId: 1, normalizedName: 1 }, { unique: true, sparse: true });

const OutreachSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    founderId: { type: String, required: true, index: true },
    startupId: { type: String, required: true, index: true },
    purpose: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    status: {
      type: String,
      enum: [
        'draft',
        'ready_to_send',
        'test_sent',
        'sent',
        'replied',
        'follow_up_required',
        'not_interested',
      ],
      default: 'draft',
      index: true,
    },
    followUpDate: { type: String, default: null },
    lastTestSentTo: { type: String, default: null },
    lastTestSentAt: { type: String, default: null },
    sendMode: { type: String, default: null },
    generationProvider: { type: String, default: 'template' },
  },
  { timestamps: true },
);

const SavedFounderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    founderId: { type: String, required: true, index: true },
    savedAt: { type: String, required: true },
  },
  { timestamps: false },
);

SavedFounderSchema.index({ userId: 1, founderId: 1 }, { unique: true });

const SearchHistorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    query: { type: String, default: '' },
    filters: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: String, required: true },
  },
  { timestamps: false },
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const StartupModel = mongoose.models.Startup || mongoose.model('Startup', StartupSchema);
export const FounderModel = mongoose.models.Founder || mongoose.model('Founder', FounderSchema);
export const OutreachModel = mongoose.models.Outreach || mongoose.model('Outreach', OutreachSchema);
export const SavedFounderModel =
  mongoose.models.SavedFounder || mongoose.model('SavedFounder', SavedFounderSchema);
export const SearchHistoryModel =
  mongoose.models.SearchHistory || mongoose.model('SearchHistory', SearchHistorySchema);
