import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileUp, MailCheck, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CommaListInput } from '../components/CommaListInput';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { ExperienceItem, ProjectItem, UserPreferences, UserProfile } from '../types';

export function ProfileSettingsPage() {
  const { user, systemStatus, setUser } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<UserProfile>(() => ({
    fullName: user?.profile.fullName || '',
    email: user?.profile.email || '',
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

  const [saving, setSaving] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const handleRequestVerification = async () => {
    setSendingVerification(true);
    try {
      const res = await api.requestEmailVerification();
      setUser(res.user);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send verification email.', 'error');
    } finally {
      setSendingVerification(false);
    }
  };

  const handleVerifyAccountEmail = async () => {
    if (!verificationCode.trim()) return;
    setVerifyingEmail(true);
    try {
      const res = await api.verifyAccountEmail(verificationCode.trim());
      setUser(res.user);
      setVerificationCode('');
      showToast(res.message || 'Account email verified.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile({ profile, preferences });
      setUser(res.user);
      showToast('Profile and preferences saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateProject = (idx: number, patch: Partial<ProjectItem>) => {
    setProfile((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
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

  return (
    <AppShell
      breadcrumbs={[{ label: 'Resume & Profile' }]}
      actions={
        <Link
          to="/app/onboarding"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <FileUp className="h-3.5 w-3.5 text-indigo-600" />
          <span>Upload New PDF Resume</span>
        </Link>
      }
    >
      <form onSubmit={handleSave} className="max-w-4xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Candidate Profile &amp; Matching Preferences
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Changes immediately update founder compatibility scores and email draft context.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {user?.emailVerified ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-600" />
              )}
              <h2 className="font-display text-base font-semibold text-slate-900">
                Account Email Verification
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                user?.isDemo
                  ? 'bg-slate-100 text-slate-700'
                  : user?.emailVerified
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {user?.isDemo
                ? 'Demo Account (Cannot Verify)'
                : user?.emailVerified
                  ? 'Verified'
                  : 'Unverified'}
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Account email: <span className="font-mono text-slate-900">{user?.email}</span>. Test-Send
            is restricted strictly to your verified account email address to prevent unauthorized
            or unverified outbound email.
          </p>

          {user?.isDemo ? (
            <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              Demo accounts cannot verify email ownership or run SMTP test-sends. Create your own
              account with a valid email address to verify and test-send.
            </p>
          ) : user?.emailVerified ? (
            <p className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
              Your account email is verified. Safe Test-Send in the Email Generator can deliver test
              drafts exclusively to <span className="font-mono">{user.email}</span> when SMTP is
              active.
            </p>
          ) : (
            <div className="space-y-3 pt-1">
              {!systemStatus?.smtpConfigured ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                  SMTP delivery is not configured on this server ({systemStatus?.smtpStatusMessage || 'SMTP disabled'}). Draft generation, editing, saving, and clipboard copy remain fully enabled.
                </p>
              ) : null}

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={handleRequestVerification}
                  disabled={sendingVerification || !systemStatus?.smtpConfigured}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <MailCheck className="h-3.5 w-3.5 text-indigo-600" />
                  <span>
                    {sendingVerification ? 'Sending code...' : 'Send 6-Digit Verification Code'}
                  </span>
                </button>

                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    aria-label="6-digit email verification code"
                    className="w-40 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyAccountEmail}
                    disabled={verifyingEmail || verificationCode.trim().length !== 6}
                    className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {verifyingEmail ? 'Verifying...' : 'Verify Account Email'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Personal &amp; Education
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={profile.fullName}
                onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Education</label>
              <input
                type="text"
                value={profile.education}
                onChange={(e) => setProfile({ ...profile, education: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Degree</label>
              <input
                type="text"
                value={profile.degree}
                onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Skills &amp; Technologies (comma-separated)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Programming Languages
              </label>
              <CommaListInput
                value={profile.programmingLanguages}
                onChange={(programmingLanguages) =>
                  setProfile({ ...profile, programmingLanguages })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Frameworks</label>
              <CommaListInput
                value={profile.frameworks}
                onChange={(frameworks) => setProfile({ ...profile, frameworks })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Databases</label>
              <CommaListInput
                value={profile.databases}
                onChange={(databases) => setProfile({ ...profile, databases })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Other Skills</label>
              <CommaListInput
                value={profile.skills}
                onChange={(skills) => setProfile({ ...profile, skills })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Career Interests
              </label>
              <CommaListInput
                value={profile.careerInterests}
                onChange={(careerInterests) => setProfile({ ...profile, careerInterests })}
                placeholder="Generative AI, Developer Tools, SaaS"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">Projects</h2>
            <button
              type="button"
              onClick={() =>
                setProfile((prev) => ({
                  ...prev,
                  projects: [...prev.projects, { title: '', description: '', technologies: [] }],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Project</span>
            </button>
          </div>

          {profile.projects.map((proj, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={proj.title}
                  onChange={(e) => updateProject(idx, { title: e.target.value })}
                  placeholder="Project title"
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium"
                />
                <button
                  type="button"
                  aria-label="Remove project"
                  onClick={() =>
                    setProfile((prev) => ({
                      ...prev,
                      projects: prev.projects.filter((_, i) => i !== idx),
                    }))
                  }
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={2}
                value={proj.description}
                onChange={(e) => updateProject(idx, { description: e.target.value })}
                placeholder="Project summary"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
              />
              <CommaListInput
                value={proj.technologies}
                onChange={(technologies) => updateProject(idx, { technologies })}
                placeholder="Technologies (comma-separated)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">Internships</h2>
            <button
              type="button"
              onClick={() => addExperience('internships')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Internship</span>
            </button>
          </div>

          {profile.internships.map((exp, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2">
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
                  onChange={(e) => updateExperience('internships', idx, { company: e.target.value })}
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
                    aria-label="Remove internship"
                    onClick={() => removeExperience('internships', idx)}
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
                placeholder="Responsibilities and outcomes"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">Work Experience</h2>
            <button
              type="button"
              onClick={() => addExperience('workExperience')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Role</span>
            </button>
          </div>

          {profile.workExperience.map((exp, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={exp.role}
                  onChange={(e) => updateExperience('workExperience', idx, { role: e.target.value })}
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
                    aria-label="Remove work experience"
                    onClick={() => removeExperience('workExperience', idx)}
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
                placeholder="Responsibilities and outcomes"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Target Preferences (comma-separated)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Preferred Roles
              </label>
              <CommaListInput
                value={preferences.preferredRoles}
                onChange={(preferredRoles) => setPreferences({ ...preferences, preferredRoles })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Preferred Locations
              </label>
              <CommaListInput
                value={preferences.preferredLocations}
                onChange={(preferredLocations) =>
                  setPreferences({ ...preferences, preferredLocations })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Preferred Industries
              </label>
              <CommaListInput
                value={preferences.preferredIndustries}
                onChange={(preferredIndustries) =>
                  setPreferences({ ...preferences, preferredIndustries })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Startup Stages
              </label>
              <CommaListInput
                value={preferences.startupStages}
                onChange={(startupStages) => setPreferences({ ...preferences, startupStages })}
              />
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
        </div>
      </form>
    </AppShell>
  );
}
