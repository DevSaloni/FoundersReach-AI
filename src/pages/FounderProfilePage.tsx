import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bookmark,
  Edit3,
  ExternalLink,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { MatchBreakdown } from '../components/MatchBreakdown';
import { CardSkeletonGrid } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type {
  EmailVerificationResult,
  FounderRecord,
  MatchResult,
  OutreachItem,
  StartupRecord,
} from '../types';

export function FounderProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [founder, setFounder] = useState<FounderRecord | null>(null);
  const [startup, setStartup] = useState<StartupRecord | null>(null);
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [outreach, setOutreach] = useState<OutreachItem[]>([]);
  const [coFounders, setCoFounders] = useState<FounderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [emailInput, setEmailInput] = useState('');
  const [emailSourceInput, setEmailSourceInput] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [standaloneEmail, setStandaloneEmail] = useState('');
  const [checkingStandalone, setCheckingStandalone] = useState(false);
  const [standaloneResult, setStandaloneResult] = useState<EmailVerificationResult | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editRole, setEditRole] = useState('');
  const [editLinkedin, setEditLinkedin] = useState('');
  const [editBackground, setEditBackground] = useState('');
  const [editExperience, setEditExperience] = useState('');
  const [savingFounder, setSavingFounder] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getFounderDetail(id);
      setFounder(res.founder);
      setStartup(res.startup);
      setMatch(res.match);
      setIsSaved(res.isSaved);
      setOutreach(res.outreach);
      setCoFounders(res.coFounders);
      setEmailInput(res.founder.publicEmail || '');
      setEmailSourceInput(res.founder.emailSource || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Founder profile could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleToggleSave = async () => {
    if (!founder) return;
    try {
      const res = await api.toggleSaveFounder(founder.id);
      setIsSaved(res.saved);
      showToast(res.saved ? 'Founder saved.' : 'Removed from saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!founder) return;
    setVerifying(true);
    try {
      const res = await api.verifyFounderEmail(founder.id, {
        email: emailInput,
        emailSource: emailSourceInput,
      });
      setFounder(res.founder);
      showToast(`Email check complete: ${res.verification.status.replace(/_/g, ' ')}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Email check failed.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleStandaloneMxCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!standaloneEmail.trim()) return;
    setCheckingStandalone(true);
    try {
      const res = await api.verifyStandaloneEmail(standaloneEmail.trim());
      setStandaloneResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'DNS MX check failed.', 'error');
    } finally {
      setCheckingStandalone(false);
    }
  };

  const startupHost = (() => {
    if (!startup?.website) return '';
    try {
      return new URL(startup.website).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  })();

  const openEditModal = () => {
    if (!founder) return;
    setEditRole(founder.role);
    setEditLinkedin(founder.linkedinUrl || '');
    setEditBackground(founder.background || '');
    setEditExperience(founder.experience || '');
    setEditOpen(true);
  };

  const handleSaveFounder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!founder) return;
    setSavingFounder(true);
    try {
      const res = await api.updateFounder(founder.id, {
        role: editRole,
        linkedinUrl: editLinkedin || null,
        background: editBackground || null,
        experience: editExperience || null,
      });
      setFounder(res.founder);
      setEditOpen(false);
      showToast('Founder details updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update founder.', 'error');
    } finally {
      setSavingFounder(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Discover Founders', to: '/app/discover' },
        { label: founder?.name || 'Founder Profile' },
      ]}
      actions={
        founder ? (
          <div className="flex items-center gap-2">
            {founder.dataOrigin === 'user_added' && !user?.isDemo ? (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Details</span>
              </button>
            ) : (
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 whitespace-nowrap">
                {user?.isDemo ? 'Demo mode (read-only)' : 'Curated sourced record (read-only)'}
              </span>
            )}
            <button
              type="button"
              onClick={handleToggleSave}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                isSaved
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{isSaved ? 'Saved' : 'Save founder'}</span>
            </button>
            <Link
              to={`/app/emails/new?founderId=${founder.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Generate Personalized Email</span>
            </Link>
          </div>
        ) : null
      }
    >
      {loading ? (
        <CardSkeletonGrid count={2} />
      ) : error || !founder || !startup || !match ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          {error || 'Founder not found.'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">{founder.name}</h1>
                <p className="mt-1 text-sm text-slate-600">
                  {founder.role} at <strong className="text-slate-900">{startup.name}</strong>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                  <span>{startup.industry}</span>
                  <span aria-hidden="true">·</span>
                  <span>{startup.location}</span>
                  <span aria-hidden="true">·</span>
                  <span>{startup.startupStage}</span>
                  <span aria-hidden="true">·</span>
                  <span>{startup.companyType}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {startup.website ? (
                  <a
                    href={startup.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span>Startup Website</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
                {founder.linkedinUrl ? (
                  <a
                    href={founder.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span>Public LinkedIn</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-500">
                    LinkedIn: Not available
                  </span>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-100 text-sm">
              <div className="space-y-3">
                <div>
                  <h2 className="text-xs font-medium text-slate-500">Founder Background</h2>
                  <p className="mt-1 text-slate-800 leading-relaxed">
                    {founder.background || 'Not available'}
                  </p>
                </div>
                <div>
                  <h2 className="text-xs font-medium text-slate-500">Experience Focus</h2>
                  <p className="mt-1 text-slate-800 leading-relaxed">
                    {founder.experience || 'Not available'}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <h2 className="text-xs font-medium text-slate-500">About {startup.name}</h2>
                  <p className="mt-1 text-slate-800 leading-relaxed">
                    {startup.description || 'Not available'}
                  </p>
                </div>
                <div>
                  <h2 className="text-xs font-medium text-slate-500">Technologies &amp; Roles</h2>
                  <p className="mt-1 text-xs text-slate-700">
                    Stack: {startup.technologies.join(' · ') || 'Not available'}
                  </p>
                  <p className="mt-1 text-xs text-slate-700">
                    Roles: {startup.hiringRoles.join(' · ') || 'Not available'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Matching Analysis */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
              Matching Analysis
            </h2>
            <MatchBreakdown match={match} />
          </div>

          {/* Contact Verification & Data Sources */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Contact Information &amp; MX Verification
                  </h2>
                </div>
                <span className="text-xs font-medium text-slate-700 capitalize">
                  Status: {founder.verificationStatus.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Public Business Email</p>
                  <p className="mt-0.5 font-mono text-slate-900">
                    {founder.publicEmail || 'Not available'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Email Source</p>
                  <p className="mt-0.5 text-slate-800">{founder.emailSource || 'Not available'}</p>
                </div>
              </div>

              {founder.verificationNote ? (
                <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
                  {founder.verificationNote}
                </p>
              ) : null}

              {founder.dataOrigin === 'user_added' && !user?.isDemo ? (
                <form onSubmit={handleVerifyEmail} className="pt-3 border-t border-slate-100 space-y-3">
                  <p className="text-xs font-medium text-slate-700">
                    Research / Verify Public Contact Email (Syntax + Backend DNS MX Lookup)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Publicly listed contact email"
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={emailSourceInput}
                      onChange={(e) => setEmailSourceInput(e.target.value)}
                      placeholder="Source URL (e.g. company /contact page)"
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={verifying || !emailInput.trim()}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {verifying ? 'Checking DNS MX...' : 'Save & Run MX Verification'}
                  </button>
                </form>
              ) : (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Curated sourced contact fields are read-only and unverified emails are never
                      fabricated. Test any publicly discovered address below via live DNS MX lookup.
                    </span>
                    <Link
                      to="/app/email-research"
                      className="font-medium text-indigo-700 hover:underline whitespace-nowrap"
                    >
                      Open Email Research →
                    </Link>
                  </div>

                  <form
                    onSubmit={handleStandaloneMxCheck}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      value={standaloneEmail}
                      onChange={(e) => setStandaloneEmail(e.target.value)}
                      placeholder={
                        startupHost
                          ? `e.g. contact@${startupHost}`
                          : 'Enter publicly observed email to check MX'
                      }
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={checkingStandalone || !standaloneEmail.trim()}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      {checkingStandalone ? 'Checking DNS...' : 'Run DNS MX Check'}
                    </button>
                  </form>

                  {standaloneResult ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                      <p className="font-medium text-slate-900 capitalize">
                        MX Result: {standaloneResult.status.replace(/_/g, ' ')}
                      </p>
                      <p className="text-slate-600 leading-relaxed">{standaloneResult.note}</p>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Data Sources &amp; Co-founders
              </h2>

              <div>
                <p className="text-xs font-medium text-slate-500 mb-1.5">Recorded Source URLs</p>
                {founder.sourceUrls.length > 0 ? (
                  <ul className="space-y-1.5 text-xs">
                    {founder.sourceUrls.map((url) => (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-700 hover:underline break-all"
                        >
                          <span>{url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">Not available</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500 mb-1.5">
                  Other Founders at {startup.name}
                </p>
                {coFounders.length === 0 ? (
                  <p className="text-xs text-slate-500">No additional founders recorded.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {coFounders.map((cf) => (
                      <li key={cf.id}>
                        <Link
                          to={`/app/founders/${cf.id}`}
                          className="text-sm font-medium text-indigo-700 hover:underline"
                        >
                          {cf.name} <span className="text-xs text-slate-500">({cf.role})</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {outreach.length > 0 ? (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-medium text-slate-500 mb-1">
                    Existing Outreach Drafts
                  </p>
                  {outreach.map((o) => (
                    <Link
                      key={o.id}
                      to="/app/outreach"
                      className="block text-xs text-indigo-700 hover:underline truncate mt-1"
                    >
                      {o.subject} ({o.status.replace(/_/g, ' ')})
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {editOpen && founder ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveFounder}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Edit Founder Details ({founder.name})
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <input
                type="text"
                required
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Verified Public LinkedIn URL (leave blank if unavailable)
              </label>
              <input
                type="url"
                value={editLinkedin}
                onChange={(e) => setEditLinkedin(e.target.value)}
                placeholder="https://www.linkedin.com/in/..."
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Background</label>
              <textarea
                rows={3}
                value={editBackground}
                onChange={(e) => setEditBackground(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Experience Focus
              </label>
              <textarea
                rows={2}
                value={editExperience}
                onChange={(e) => setEditExperience(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingFounder}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingFounder ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AppShell>
  );
}
