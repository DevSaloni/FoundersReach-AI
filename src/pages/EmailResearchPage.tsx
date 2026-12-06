import { useState, type FormEvent } from 'react';
import { ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { EmailVerificationResult } from '../types';

export function EmailResearchPage() {
  const { showToast } = useToast();
  const [emailInput, setEmailInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<EmailVerificationResult | null>(null);

  const handleCheck = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;
    setChecking(true);
    try {
      const res = await api.verifyStandaloneEmail(emailInput.trim());
      setResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Check failed.', 'error');
    } finally {
      setChecking(false);
    }
  };

  return (
    <AppShell breadcrumbs={[{ label: 'Email Research & Verification' }]}>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Founder Email Research &amp; DNS MX Validation
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compliance-first contact research workflow, real backend DNS MX verification, and
            cost estimates for 1,000 founders.
          </p>
        </div>

        {/* Live Verification Tool */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Live Email Syntax &amp; Backend DNS MX Checker
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Test any publicly discovered business email address. The backend validates RFC syntax
            and executes <span className="font-mono">dns.promises.resolveMx(domain)</span>. Note:
            an active MX record proves a domain accepts mail—not that an individual mailbox exists.
          </p>

          <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="e.g. contact@composio.dev"
              className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={checking || !emailInput.trim()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              {checking ? 'Checking DNS...' : 'Run Syntax + MX Check'}
            </button>
          </form>

          {result ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium text-slate-900">
                  {result.status === 'mx_record_found' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-amber-600" />
                  )}
                  <span className="capitalize">
                    Status: {result.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <span className="font-mono text-slate-500 tabular-nums">
                  {result.checkedAt.slice(0, 19).replace('T', ' ')} UTC
                </span>
              </div>

              <p className="text-slate-700 leading-relaxed">{result.note}</p>

              {result.mxRecords.length > 0 ? (
                <div className="pt-2 border-t border-slate-200">
                  <p className="font-medium text-slate-700 mb-1">Discovered MX Exchangers</p>
                  <ul className="space-y-1 font-mono text-[11px] text-slate-600">
                    {result.mxRecords.map((mx) => (
                      <li key={mx.exchange}>
                        Priority {mx.priority} · {mx.exchange}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Research Methodology */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Compliant Public-Source Email Methodology
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 leading-relaxed">
            <div className="space-y-2">
              <p className="font-medium text-slate-900">Accepted Public Sources</p>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                <li>Official company contact / team / press pages.</li>
                <li>Founder-published emails on personal blogs or GitHub profiles.</li>
                <li>Official startup directory contact emails (YC / accelerator portfolios).</li>
                <li>Manually verified business emails attributed with a source URL.</li>
              </ul>
            </div>
            <div className="space-y-2">
              <p className="font-medium text-slate-900">Explicit Guardrails</p>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                <li>No automated scraping of LinkedIn or restricted websites.</li>
                <li>No pattern-guessed emails marked as verified.</li>
                <li>Unavailable founder emails remain null until sourced.</li>
                <li>Honest status labels distinguish MX checks from mailbox verification.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* 1,000 Founders Cost Estimate */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Cost Estimation for 1,000 Founders (Planning Estimates)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              All figures below are rough estimates with explicit assumptions—actual vendor pricing
              varies and should be verified before procurement.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-3.5 py-2.5">Approach</th>
                  <th className="px-3.5 py-2.5">Estimated Cost / 1,000 Founders</th>
                  <th className="px-3.5 py-2.5">Assumptions</th>
                  <th className="px-3.5 py-2.5">Trade-offs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="px-3.5 py-3 font-medium text-slate-900">
                    Public-Source Curation + Built-in DNS MX Lookup
                  </td>
                  <td className="px-3.5 py-3 font-mono tabular-nums">$0 – $25 (est.)</td>
                  <td className="px-3.5 py-3">
                    Self-researched or minimal student research tooling; uses Node.js{' '}
                    <span className="font-mono">resolveMx</span> at $0 API cost.
                  </td>
                  <td className="px-3.5 py-3">
                    Highest accuracy and TOS compliance; lower research throughput (~3–5 min per
                    record).
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-3 font-medium text-slate-900">
                    Commercial Enrichment + Bulk Verification APIs
                  </td>
                  <td className="px-3.5 py-3 font-mono tabular-nums">~$49 – $149 (est.)</td>
                  <td className="px-3.5 py-3">
                    Assumes entry B2B enrichment subscription (~$49–$99/mo for 1,000 credits) plus
                    bulk verification checks (~$10–$50/1,000).
                  </td>
                  <td className="px-3.5 py-3">
                    Fast discovery; catch-all domains remain uncertain; recurring subscription cost.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
