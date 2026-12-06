import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  Eye,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { DiscoveryItem, EmailPurpose, FounderRecord, MatchResult, StartupRecord } from '../types';

const PURPOSES: Array<{ value: EmailPurpose; label: string }> = [
  { value: 'fullstack', label: 'Full-stack developer opportunity' },
  { value: 'internship', label: 'Internship opportunity' },
  { value: 'frontend', label: 'Frontend developer opportunity' },
  { value: 'backend', label: 'Backend developer opportunity' },
  { value: 'genai', label: 'GenAI developer opportunity' },
  { value: 'networking', label: 'General networking' },
];

function getDateDaysFromNow(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function EmailGeneratorPage() {
  const { user, systemStatus } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialFounderId = searchParams.get('founderId') || '';
  const initialOutreachId = searchParams.get('outreachId') || '';

  const [founders, setFounders] = useState<DiscoveryItem[]>([]);
  const [selectedFounderId, setSelectedFounderId] = useState(initialFounderId);
  const [purpose, setPurpose] = useState<EmailPurpose>('fullstack');
  const [providerChoice, setProviderChoice] = useState<'auto' | 'template' | 'gemini' | 'ollama'>(
    'template',
  );

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [generationNote, setGenerationNote] = useState('');
  const [usedProvider, setUsedProvider] = useState<'template' | 'gemini' | 'ollama'>('template');
  const [activeFounder, setActiveFounder] = useState<FounderRecord | null>(null);
  const [activeStartup, setActiveStartup] = useState<StartupRecord | null>(null);
  const [activeMatch, setActiveMatch] = useState<MatchResult | null>(null);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedOutreachId, setSavedOutreachId] = useState<string | null>(initialOutreachId || null);
  const [loadingExisting, setLoadingExisting] = useState(Boolean(initialOutreachId));
  const [previewMode, setPreviewMode] = useState(false);
  const [copiedField, setCopiedField] = useState<'subject' | 'body' | null>(null);

  // Test-send modal state
  const [testSendOpen, setTestSendOpen] = useState(false);
  const [testConfirmed, setTestConfirmed] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const testRecipient = user?.email || '';
  const canUseTestSend = Boolean(
    user && !user.isDemo && user.emailVerified && systemStatus?.smtpConfigured,
  );
  const testSendDisabledReason = user?.isDemo
    ? 'Demo accounts cannot send test emails. Register your own account and verify your email address.'
    : !user?.emailVerified
      ? 'Verify your account email address in Profile Settings before sending test emails.'
      : !systemStatus?.smtpConfigured
        ? `SMTP is not configured on the server (${systemStatus?.smtpStatusMessage || 'SMTP disabled'}).`
        : '';

  useEffect(() => {
    let active = true;
    api
      .discoverFounders({ sort: 'match', limit: '100' })
      .then((res) => {
        if (!active) return;
        setFounders(res.items);
        if (!initialFounderId && !initialOutreachId && res.items.length > 0) {
          setSelectedFounderId(res.items[0].founder.id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialFounderId, initialOutreachId]);

  useEffect(() => {
    if (!initialOutreachId) return;
    let active = true;
    setLoadingExisting(true);
    api
      .getOutreach(initialOutreachId)
      .then((res) => {
        if (!active) return;
        setSavedOutreachId(res.outreach.id);
        setSelectedFounderId(res.outreach.founderId);
        setPurpose(res.outreach.purpose);
        setSubject(res.outreach.subject);
        setBody(res.outreach.body);
        setFollowUpDate(res.outreach.followUpDate || '');
        setUsedProvider(res.outreach.generationProvider);
        setActiveFounder(res.outreach.founder || null);
        setActiveStartup(res.outreach.startup || null);
        setActiveMatch(res.match);
        setGenerationNote(
          `Loaded saved draft (${res.outreach.status.replace(/_/g, ' ')}). Edit freely or regenerate.`,
        );
      })
      .catch((err) => {
        if (active) {
          showToast(err instanceof Error ? err.message : 'Could not load saved draft.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });
    return () => {
      active = false;
    };
  }, [initialOutreachId, showToast]);

  const handleGenerate = async (targetFounderId = selectedFounderId) => {
    if (!targetFounderId) {
      showToast('Select a founder first.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.generateEmail({
        founderId: targetFounderId,
        purpose,
        provider: providerChoice,
      });
      setSubject(res.subject);
      setBody(res.body);
      setUsedProvider(res.provider);
      setGenerationNote(res.note);
      setActiveFounder(res.founder);
      setActiveStartup(res.startup);
      setActiveMatch(res.match);
      setSavedOutreachId(null);
      showToast('Personalized email draft generated from verified data.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate email.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (selectedFounderId && !loadingExisting && !initialOutreachId && !subject && !body) {
      handleGenerate(selectedFounderId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFounderId, loadingExisting]);

  const handleCopy = async (kind: 'subject' | 'body') => {
    const text = kind === 'subject' ? subject : body;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedField(kind);
    showToast(`Copied ${kind} to clipboard.`, 'success');
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleSaveDraft = async (): Promise<string | null> => {
    if (!selectedFounderId || !subject.trim() || !body.trim()) {
      showToast('Subject and body are required before saving.', 'error');
      return null;
    }
    setSaving(true);
    try {
      if (savedOutreachId) {
        const res = await api.updateOutreach(savedOutreachId, {
          subject,
          body,
          purpose,
          followUpDate: followUpDate || null,
        });
        showToast('Draft updated in Outreach Tracker.', 'success');
        return res.outreach.id;
      }
      const res = await api.saveOutreach({
        founderId: selectedFounderId,
        purpose,
        subject,
        body,
        status: 'draft',
        followUpDate: followUpDate || null,
        generationProvider: usedProvider,
      });
      setSavedOutreachId(res.outreach.id);
      showToast('Draft saved to Outreach Tracker.', 'success');
      return res.outreach.id;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save draft.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleOpenTestSend = async () => {
    if (!canUseTestSend) {
      showToast(testSendDisabledReason || 'Test-send is unavailable.', 'info');
      return;
    }
    setTestConfirmed(false);
    if (!savedOutreachId) {
      const createdId = await handleSaveDraft();
      if (!createdId) return;
    }
    setTestSendOpen(true);
  };

  const handleExecuteTestSend = async () => {
    if (!savedOutreachId || !testConfirmed || !canUseTestSend) return;
    setSendingTest(true);
    try {
      const res = await api.testSendOutreach(savedOutreachId, {
        testRecipientEmail: testRecipient,
        confirmed: true,
        subject,
        body,
        followUpDate: followUpDate || null,
      });
      setTestSendOpen(false);
      setTestConfirmed(false);
      showToast(res.result.message, 'success');
      navigate('/app/outreach');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Test-send failed.', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Email Generator' },
      ]}
      actions={
        <Link
          to="/app/outreach"
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          View Outreach Tracker
        </Link>
      }
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Personalized Cold Email Generator
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drafts cite only verified skills, projects, and stored startup facts. Real founder
            delivery is safely disabled; use Test-Send to verify in your own inbox.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Controls */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Select Founder &amp; Startup
                </label>
                <select
                  value={selectedFounderId}
                  onChange={(e) => {
                    setSelectedFounderId(e.target.value);
                    handleGenerate(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {founders.map((item) => (
                    <option key={item.founder.id} value={item.founder.id}>
                      {item.founder.name} — {item.startup.name} ({item.match.overallScore}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Outreach Purpose
                </label>
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value as EmailPurpose)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {PURPOSES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Generation Engine
                </label>
                <select
                  value={providerChoice}
                  onChange={(e) =>
                    setProviderChoice(
                      e.target.value as 'auto' | 'template' | 'gemini' | 'ollama',
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="template">Deterministic Grounded Template (Free)</option>
                  {systemStatus?.aiProviders.geminiConfigured ? (
                    <option value="gemini">Gemini AI (Grounded Server Key)</option>
                  ) : null}
                  {systemStatus?.aiProviders.ollamaConfigured ? (
                    <option value="ollama">Local Ollama ({systemStatus.aiProviders.ollamaModel})</option>
                  ) : null}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="composer-followup-date"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Follow-up Date (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setFollowUpDate(getDateDaysFromNow(5))}
                    className="text-[11px] font-medium text-indigo-700 hover:underline"
                  >
                    +5 days
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="composer-followup-date"
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900"
                  />
                  {followUpDate ? (
                    <button
                      type="button"
                      onClick={() => setFollowUpDate('')}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleGenerate()}
                disabled={generating || !selectedFounderId}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
                <span>{generating ? 'Generating...' : 'Regenerate Email'}</span>
              </button>

              {generationNote ? (
                <p className="text-xs text-slate-500 leading-relaxed">{generationNote}</p>
              ) : null}
            </div>

            {activeFounder && activeStartup && activeMatch ? (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
                <p className="font-display text-sm font-semibold text-slate-900">
                  Grounded Facts Used
                </p>
                <p className="text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Startup:</strong> {activeStartup.name} (
                  {activeStartup.industry} · {activeStartup.location})
                </p>
                <p className="text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Match ({activeMatch.overallScore}%):</strong>{' '}
                  {activeMatch.explanation}
                </p>
                <p className="text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Your Verified Projects:</strong>{' '}
                  {user?.profile.projects.map((p) => p.title).join(', ') || 'None added yet'}
                </p>
              </div>
            ) : null}
          </div>

          {/* Right Composer */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(false)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      !previewMode
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Edit Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(true)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                      previewMode
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('subject')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedField === 'subject' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copy Subject</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('body')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedField === 'body' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copy Email</span>
                  </button>
                </div>
              </div>

              {!previewMode ? (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="email-subject"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Subject Line
                    </label>
                    <input
                      id="email-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="email-body"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Email Body
                    </label>
                    <textarea
                      id="email-body"
                      rows={13}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 leading-relaxed focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-5 space-y-3">
                  <p className="text-xs text-slate-500">
                    To: {activeFounder?.name} ({activeFounder?.publicEmail || 'Public email not available'})
                  </p>
                  <p className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3">
                    Subject: {subject}
                  </p>
                  <div className="whitespace-pre-wrap text-sm text-slate-800 leading-relaxed">
                    {body}
                  </div>
                </div>
              )}

              {/* Safe Send Notice */}
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="space-y-1">
                  <p className="font-medium">
                    Safe Outreach Mode (
                    {canUseTestSend
                      ? `SMTP Ready — Verified Account (${user?.email})`
                      : user?.isDemo
                        ? 'Demo Account — Test-Send Disabled'
                        : !user?.emailVerified
                          ? 'Account Email Unverified — Test-Send Locked'
                          : 'SMTP Not Configured — Draft & Copy Mode'}
                    )
                  </p>
                  <p className="leading-relaxed">
                    Live emails are never dispatched to real founders from this workspace. Draft
                    generation, editing, saving, and clipboard copy remain fully active.{' '}
                    {testSendDisabledReason ? (
                      <>
                        {testSendDisabledReason}{' '}
                        {!user?.isDemo && !user?.emailVerified ? (
                          <Link to="/app/profile" className="font-medium underline">
                            Verify your email in Profile Settings
                          </Link>
                        ) : null}
                      </>
                    ) : (
                      'Use Test-Send to deliver a copy strictly to your own verified account email.'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Save className="h-4 w-4 text-slate-500" />
                  <span>{saving ? 'Saving...' : savedOutreachId ? 'Update Draft' : 'Save Draft'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenTestSend}
                  disabled={!canUseTestSend}
                  title={testSendDisabledReason || 'Send test copy to your verified email'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="h-4 w-4" />
                  <span>Review &amp; Test-Send to Myself</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Safe Test-Send Confirmation Dialog */}
      {testSendOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Confirm Safe Test-Send
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              SMTP delivery will transmit a test copy strictly to your verified account email below.
              Arbitrary third-party and founder addresses are blocked on the server.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Verified Account Email (Locked)
              </label>
              <input
                type="email"
                readOnly
                value={testRecipient}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-700"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={testConfirmed}
                onChange={(e) => setTestConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-indigo-600"
              />
              <span>
                I have reviewed the subject and body and confirm this test-send is addressed to my
                own verified inbox ({testRecipient}).
              </span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTestSendOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!testConfirmed || !canUseTestSend || sendingTest}
                onClick={handleExecuteTestSend}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {sendingTest ? 'Sending via SMTP...' : 'Confirm Test-Send'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
