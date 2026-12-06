import { useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CommaListInput } from '../components/CommaListInput';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { ExperienceItem, ProjectItem, UserPreferences, UserProfile } from '../types';

const SAMPLE_RESUME_TEXT = `Rohan Kulkarni
rohan.kulkarni@example.com
Education
B.Tech in Computer Science and Engineering — NIT Karnataka, Surathkal (2025)

Technical Skills
Languages: TypeScript, JavaScript, Python, Go
Frameworks: React, Node.js, Express, Next.js, FastAPI
Databases: PostgreSQL, MongoDB, Redis
Tools: Docker, REST APIs, Git

Internship Experience
Software Engineering Intern | CloudScale Systems | May 2024 - Jul 2024
- Built TypeScript and React dashboard modules and optimized PostgreSQL reporting queries.

Projects
TraceFlow API Monitor | TypeScript, Node.js, React, PostgreSQL
- Built a lightweight HTTP trace collector and latency chart viewer for microservice endpoints.

PromptEval Bench | Python, FastAPI, React
- Created an automated evaluation runner for comparing prompt outputs across test suites.

Career Interests
Developer Tools, Generative AI, SaaS`;

const ROLE_OPTIONS = [
  'Full-Stack Developer',
  'Frontend Developer',
  'Backend Engineer',
  'GenAI Engineer',
  'Software Engineering Intern',
  'MLOps Engineer',
];

const LOCATION_OPTIONS = ['Bengaluru', 'Delhi NCR', 'Mumbai', 'Hyderabad', 'Pune', 'Chennai', 'Remote'];

const INDUSTRY_OPTIONS = [
  'Generative AI',
  'Artificial Intelligence',
  'Developer Tools',
  'SaaS',
  'Fintech',
  'HealthTech',
  'HRTech',
  'E-commerce',
];

const STAGE_OPTIONS = ['Pre-Seed', 'Seed', 'Series A', 'Series B', 'Series C', 'Growth'];

export function OnboardingPage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string>('');
  const [extractionMethodLabel, setExtractionMethodLabel] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [pasteMode, setPasteMode] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(() => ({
    fullName: user?.profile.fullName || user?.name || '',
    email: user?.profile.email || user?.email || '',
    education: user?.profile.education || '',
    degree: user?.profile.degree || '',
    skills: user?.profile.skills || [],
    programmingLanguages: user?.profile.programmingLanguages || [],
    frameworks: user?.profile.frameworks || [],
    databases: user?.profile.databases || [],
    workExperience: user?.profile.workExperience || [],
    internships: user?.profile.internships || [],
    projects: user?.profile.projects || [],
    careerInterests: user?.profile.careerInterests || [],
    resumeFileName: user?.profile.resumeFileName || null,
    resumeRawText: user?.profile.resumeRawText || '',
    resumeExtractedAt: user?.profile.resumeExtractedAt || null,
  }));

  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    preferredRoles: user?.preferences.preferredRoles || [],
    preferredLocations: user?.preferences.preferredLocations || [],
    preferredIndustries: user?.preferences.preferredIndustries || [],
    startupStages: user?.preferences.startupStages || [],
    workMode: user?.preferences.workMode || 'Any',
  }));

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractError('');
    setWarnings([]);
    setExtractionMethodLabel('');
    setUploading(true);
    setUploadProgress(5);
    setUploadStatusMsg('Preparing PDF resume...');

    try {
      const res = await api.uploadResumePdf(file, (prog) => {
        setUploadProgress(prog.percent);
        setUploadStatusMsg(prog.message);
      });
      setProfile((prev) => ({
        ...res.extracted,
        fullName: res.extracted.fullName || prev.fullName,
        email: res.extracted.email || prev.email,
      }));
      setWarnings(res.warnings);
      const methodLabel =
        res.extractionMethod === 'ocr'
          ? `Tesseract OCR fallback (${res.ocrPagesCount ?? res.pagesProcessed ?? 1} scanned page${(res.ocrPagesCount ?? 1) === 1 ? '' : 's'})`
          : res.extractionMethod === 'hybrid'
            ? `Hybrid PDF.js text + Tesseract OCR (${res.ocrPagesCount ?? 1} scanned page${(res.ocrPagesCount ?? 1) === 1 ? '' : 's'})`
            : `PDF.js selectable text (${res.pagesProcessed ?? 1} page${(res.pagesProcessed ?? 1) === 1 ? '' : 's'})`;
      setExtractionMethodLabel(methodLabel);
      showToast(
        res.ocrUsed
          ? 'Scanned PDF processed with OCR. Please review every extracted field carefully.'
          : 'Resume text extracted. Review every field before saving.',
        'success',
      );
      setStep(2);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'PDF extraction failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleParseText = async (textToParse: string, label: string) => {
    setExtractError('');
    setWarnings([]);
    setUploading(true);
    try {
      const res = await api.parseResumeText(textToParse, label);
      setProfile((prev) => ({
        ...res.extracted,
        fullName: res.extracted.fullName || prev.fullName,
        email: res.extracted.email || prev.email,
      }));
      setWarnings(res.warnings);
      showToast('Structured profile extracted from resume text.', 'success');
      setStep(2);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Could not parse resume text.');
    } finally {
      setUploading(false);
    }
  };

  const togglePref = (
    field: 'preferredRoles' | 'preferredLocations' | 'preferredIndustries' | 'startupStages',
    value: string,
  ) => {
    setPreferences((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((v) => v !== value) : [...prev[field], value],
      };
    });
  };

  const addProject = () => {
    setProfile((prev) => ({
      ...prev,
      projects: [...prev.projects, { title: '', description: '', technologies: [] }],
    }));
  };

  const updateProject = (idx: number, patch: Partial<ProjectItem>) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  };

  const removeProject = (idx: number) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx),
    }));
  };

  const addExperience = (kind: 'internships' | 'workExperience') => {
    const empty: ExperienceItem = { role: '', company: '', duration: '', description: '' };
    setProfile((prev) => ({ ...prev, [kind]: [...prev[kind], empty] }));
  };

  const updateExperience = (
    kind: 'internships' | 'workExperience',
    idx: number,
    patch: Partial<ExperienceItem>,
  ) => {
    setProfile((prev) => ({
      ...prev,
      [kind]: prev[kind].map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeExperience = (kind: 'internships' | 'workExperience', idx: number) => {
    setProfile((prev) => ({
      ...prev,
      [kind]: prev[kind].filter((_, i) => i !== idx),
    }));
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const res = await api.updateProfile({ profile, preferences });
      setUser(res.user);
      showToast('Profile and preferences saved. Matches recalculated.', 'success');
      navigate('/app/discover');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const steps = [
    { num: 1, label: 'Upload Resume' },
    { num: 2, label: 'Extracted Profile' },
    { num: 3, label: 'Review & Edit' },
    { num: 4, label: 'Preferences' },
    { num: 5, label: 'Save Profile' },
  ] as const;

  return (
    <AppShell breadcrumbs={[{ label: 'Onboarding & Resume' }]}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Resume Upload &amp; Profile Setup
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload your PDF resume, verify extracted skills and projects, and set your startup
            preferences. Missing details are never invented.
          </p>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {steps.map((s) => {
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                    : completed
                      ? 'border-emerald-200 bg-white text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="font-mono tabular-nums">0{s.num}</span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* STEP 1: Upload Resume */}
        {step === 1 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Step 1: Upload PDF Resume
                </h2>
                <p className="text-sm text-slate-600">
                  Max 5 MB PDF. Extracts selectable text via PDF.js first, with automatic
                  Tesseract OCR fallback for scanned image-only PDFs.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPasteMode(false)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    !pasteMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  PDF File
                </button>
                <button
                  type="button"
                  onClick={() => setPasteMode(true)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    pasteMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Paste Text
                </button>
              </div>
            </div>

            {extractError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium">Extraction issue</p>
                  <p className="mt-0.5">{extractError}</p>
                </div>
              </div>
            ) : null}

            {!pasteMode ? (
              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/20 transition-colors">
                <FileUp className="h-8 w-8 text-indigo-600" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  Click to choose a PDF resume file
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {profile.resumeFileName
                    ? `Current file: ${profile.resumeFileName}`
                    : 'Supports text-based and scanned image-only PDF resumes up to 5 MB'}
                </p>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  disabled={uploading}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={8}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste your resume text here to extract structured skills and projects..."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setPastedText(SAMPLE_RESUME_TEXT)}
                    className="text-xs font-medium text-indigo-700 hover:underline"
                  >
                    Load sample developer resume text for testing
                  </button>
                  <button
                    type="button"
                    disabled={uploading || pastedText.trim().length < 20}
                    onClick={() => handleParseText(pastedText, 'Pasted_Resume.txt')}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {uploading ? 'Extracting...' : 'Extract Profile'}
                  </button>
                </div>
              </div>
            )}

            {uploading && !pasteMode ? (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 space-y-2" aria-live="polite">
                <div className="flex items-center justify-between gap-3 text-xs text-indigo-900 font-medium">
                  <span>{uploadStatusMsg || 'Extracting PDF text...'}</span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-indigo-100 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Skip upload &amp; enter profile manually
              </button>
              {profile.resumeRawText ? (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  <span>View extracted data</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* STEP 2: Extracted Professional Profile */}
        {step === 2 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Step 2: Extracted Professional Profile
              </h2>
              <p className="text-sm text-slate-600">
                Here is exactly what was detected from{' '}
                <span className="font-medium text-slate-800">
                  {profile.resumeFileName || 'your resume'}
                </span>
                {extractionMethodLabel ? (
                  <>
                    {' '}via <span className="font-medium text-indigo-700">{extractionMethodLabel}</span>
                  </>
                ) : null}
                . Unmatched fields were left blank.
              </p>
            </div>

            {warnings.length > 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1">
                {warnings.map((w) => (
                  <p key={w}>• {w}</p>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <p className="text-xs font-medium text-slate-500">Identity &amp; Education</p>
                <p>
                  <span className="text-slate-500">Name:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {profile.fullName || 'Not detected'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Email:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {profile.email || 'Not detected'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Degree:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {profile.degree || 'Not detected'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Education:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {profile.education || 'Not detected'}
                  </span>
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <p className="text-xs font-medium text-slate-500">Detected Technical Stack</p>
                <p>
                  <span className="text-slate-500">Languages:</span>{' '}
                  <span className="text-slate-900">
                    {profile.programmingLanguages.join(' · ') || 'None detected'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Frameworks:</span>{' '}
                  <span className="text-slate-900">
                    {profile.frameworks.join(' · ') || 'None detected'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Databases:</span>{' '}
                  <span className="text-slate-900">
                    {profile.databases.join(' · ') || 'None detected'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Projects / Internships:</span>{' '}
                  <span className="font-mono tabular-nums text-slate-900">
                    {profile.projects.length} projects · {profile.internships.length} internships
                  </span>
                </p>
              </div>
            </div>

            {profile.resumeRawText ? (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1.5">
                  Raw Extracted Resume Text
                </p>
                <pre className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 whitespace-pre-wrap">
                  {profile.resumeRawText}
                </pre>
              </div>
            ) : null}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Re-upload</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <span>Review &amp; Edit Details</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* STEP 3: Manual Review & Edit */}
        {step === 3 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Step 3: Review &amp; Edit Professional Information
              </h2>
              <p className="text-sm text-slate-600">
                Verify or edit all details. Separate multiple items with commas.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                <input
                  type="text"
                  value={profile.fullName}
                  onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  College / University
                </label>
                <input
                  type="text"
                  value={profile.education}
                  onChange={(e) => setProfile({ ...profile, education: e.target.value })}
                  placeholder="e.g., RV College of Engineering, Bengaluru"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Degree</label>
                <input
                  type="text"
                  value={profile.degree}
                  onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
                  placeholder="e.g., B.E. Computer Science (2025)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Programming Languages (comma-separated)
                </label>
                <CommaListInput
                  value={profile.programmingLanguages}
                  onChange={(programmingLanguages) =>
                    setProfile({ ...profile, programmingLanguages })
                  }
                  placeholder="TypeScript, Python, Go"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Frameworks &amp; Libraries (comma-separated)
                </label>
                <CommaListInput
                  value={profile.frameworks}
                  onChange={(frameworks) => setProfile({ ...profile, frameworks })}
                  placeholder="React, Node.js, FastAPI"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Databases (comma-separated)
                </label>
                <CommaListInput
                  value={profile.databases}
                  onChange={(databases) => setProfile({ ...profile, databases })}
                  placeholder="PostgreSQL, MongoDB, Redis"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Additional Skills (comma-separated)
                </label>
                <CommaListInput
                  value={profile.skills}
                  onChange={(skills) => setProfile({ ...profile, skills })}
                  placeholder="Docker, REST APIs, System Design"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Career Interests (comma-separated)
                </label>
                <CommaListInput
                  value={profile.careerInterests}
                  onChange={(careerInterests) => setProfile({ ...profile, careerInterests })}
                  placeholder="Generative AI, Developer Tools, SaaS, Fintech"
                />
              </div>
            </div>

            {/* Projects */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Projects</h3>
                <button
                  type="button"
                  onClick={addProject}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add project</span>
                </button>
              </div>
              {profile.projects.map((proj, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={proj.title}
                      onChange={(e) => updateProject(idx, { title: e.target.value })}
                      placeholder="Project title"
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => removeProject(idx)}
                      aria-label="Remove project"
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={proj.description}
                    onChange={(e) => updateProject(idx, { description: e.target.value })}
                    placeholder="Concise description of what you built and achieved"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                  />
                  <CommaListInput
                    value={proj.technologies}
                    onChange={(technologies) => updateProject(idx, { technologies })}
                    placeholder="Technologies used (comma-separated)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>

            {/* Internships */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Internships</h3>
                <button
                  type="button"
                  onClick={() => addExperience('internships')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add internship</span>
                </button>
              </div>
              {profile.internships.map((exp, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={exp.role}
                      onChange={(e) => updateExperience('internships', idx, { role: e.target.value })}
                      placeholder="Role"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={exp.company}
                      onChange={(e) =>
                        updateExperience('internships', idx, { company: e.target.value })
                      }
                      placeholder="Company"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={exp.duration}
                        onChange={(e) =>
                          updateExperience('internships', idx, { duration: e.target.value })
                        }
                        placeholder="Duration"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => removeExperience('internships', idx)}
                        aria-label="Remove internship"
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={exp.description}
                    onChange={(e) =>
                      updateExperience('internships', idx, { description: e.target.value })
                    }
                    placeholder="Key responsibilities and outcomes"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>

            {/* Work Experience */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Work Experience</h3>
                <button
                  type="button"
                  onClick={() => addExperience('workExperience')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add role</span>
                </button>
              </div>
              {profile.workExperience.map((exp, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={exp.role}
                      onChange={(e) =>
                        updateExperience('workExperience', idx, { role: e.target.value })
                      }
                      placeholder="Role"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={exp.company}
                      onChange={(e) =>
                        updateExperience('workExperience', idx, { company: e.target.value })
                      }
                      placeholder="Company"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={exp.duration}
                        onChange={(e) =>
                          updateExperience('workExperience', idx, { duration: e.target.value })
                        }
                        placeholder="Duration"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => removeExperience('workExperience', idx)}
                        aria-label="Remove work experience"
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={exp.description}
                    onChange={(e) =>
                      updateExperience('workExperience', idx, { description: e.target.value })
                    }
                    placeholder="Key responsibilities and outcomes"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <span>Set Preferences</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* STEP 4: Preferences */}
        {step === 4 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Step 4: Target Roles &amp; Startup Preferences
              </h2>
              <p className="text-sm text-slate-600">
                These preferences feed directly into the 40/25/15/10/10 startup matching formula.
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Preferred Roles</p>
              <div className="flex flex-wrap gap-2">
                {ROLE_OPTIONS.map((role) => {
                  const active = preferences.preferredRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => togglePref('preferredRoles', role)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Preferred Locations</p>
              <div className="flex flex-wrap gap-2">
                {LOCATION_OPTIONS.map((loc) => {
                  const active = preferences.preferredLocations.includes(loc);
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => togglePref('preferredLocations', loc)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {loc}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Preferred Industries</p>
              <div className="flex flex-wrap gap-2">
                {INDUSTRY_OPTIONS.map((ind) => {
                  const active = preferences.preferredIndustries.includes(ind);
                  return (
                    <button
                      key={ind}
                      type="button"
                      onClick={() => togglePref('preferredIndustries', ind)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {ind}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Startup Stage Preferences</p>
              <div className="flex flex-wrap gap-2">
                {STAGE_OPTIONS.map((st) => {
                  const active = preferences.startupStages.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => togglePref('startupStages', st)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Work Mode Preference</p>
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                {(['Remote', 'Hybrid', 'Onsite', 'Any'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPreferences({ ...preferences, workMode: mode })}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      preferences.workMode === mode
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(5)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <span>Review &amp; Save</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* STEP 5: Final Save */}
        {step === 5 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-indigo-600 mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Step 5: Confirm &amp; Save Profile
                </h2>
                <p className="text-sm text-slate-600">
                  Your profile will be saved and used immediately to rank all startups and founders
                  and ground your outreach drafts.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">Candidate</p>
                <p className="mt-1 font-medium text-slate-900">
                  {profile.fullName || 'Not specified'}
                </p>
                <p className="text-slate-600">{profile.email || 'No email set'}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {profile.degree || profile.education || 'Education not specified'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Preferences</p>
                <p className="mt-1 text-slate-800">
                  Roles: {preferences.preferredRoles.join(', ') || 'Any'}
                </p>
                <p className="text-slate-800">
                  Locations: {preferences.preferredLocations.join(', ') || 'Any'}
                </p>
                <p className="text-slate-800">
                  Industries: {preferences.preferredIndustries.join(', ') || 'Any'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <span>{saving ? 'Saving profile...' : 'Save & Discover Founders'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
