import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  FileUp,
  Mail,
  Send,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { EmptyState } from '../components/EmptyState';
import { CardSkeletonGrid } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { DashboardSummary } from '../types';

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboardSummary()
      .then((data) => {
        if (active) {
          setSummary(data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      breadcrumbs={[{ label: 'Dashboard' }]}
      actions={
        <Link
          to="/app/discover"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Discover Founders</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Welcome & Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Welcome back, {user?.profile.fullName || user?.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Your startup matches, outreach pipeline, and profile readiness at a glance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/app/onboarding"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileUp className="h-3.5 w-3.5 text-indigo-600" />
              <span>Upload / Update Resume</span>
            </Link>
            <Link
              to="/app/emails/new"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Mail className="h-3.5 w-3.5 text-indigo-600" />
              <span>Draft Cold Email</span>
            </Link>
          </div>
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        ) : null}

        {loading || !summary ? (
          <CardSkeletonGrid count={4} />
        ) : (
          <>
            {/* Real Statistics Row */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                { label: 'Total Startups Available', value: summary.stats.totalStartups },
                { label: 'Relevant Founders (50%+)', value: summary.stats.relevantFounders },
                { label: 'Draft Emails', value: summary.stats.draftEmails },
                { label: 'Emails / Test-Sent', value: summary.stats.emailsSent },
                { label: 'Follow-ups Pending', value: summary.stats.followUpsPending },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                  <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Profile Completion + Top Startups */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Profile Completion
                  </h2>
                  <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                    {summary.profileCompletion.percentage}%
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${summary.profileCompletion.percentage}%` }}
                  />
                </div>

                <ul className="space-y-2 pt-1">
                  {summary.profileCompletion.checks.map((check) => (
                    <li
                      key={check.label}
                      className="flex items-center gap-2.5 text-sm text-slate-700"
                    >
                      {check.done ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                      )}
                      <span className={check.done ? 'text-slate-700' : 'text-slate-500'}>
                        {check.label}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <Link
                    to="/app/profile"
                    className="text-xs font-medium text-indigo-700 hover:underline"
                  >
                    Edit profile &amp; preferences
                  </Link>
                  <Link
                    to="/app/onboarding"
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Open resume wizard
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Top Matching Indian Startups
                  </h2>
                  <Link
                    to="/app/discover"
                    className="text-xs font-medium text-indigo-700 hover:underline"
                  >
                    View all matches
                  </Link>
                </div>

                <div className="divide-y divide-slate-100">
                  {summary.topStartups.map((item) => (
                    <div
                      key={item.startup.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Link
                            to={`/app/founders/${item.leadFounder.id}`}
                            className="hover:text-indigo-700 truncate"
                          >
                            {item.startup.name}
                          </Link>
                          <span className="text-slate-300">·</span>
                          <span className="text-xs font-normal text-slate-500">
                            {item.startup.industry} · {item.startup.location}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-1">
                          {item.match.explanation}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                          {item.match.overallScore}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Recommended Founders */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Recommended Founders
                </h2>
                <Link
                  to="/app/discover"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                >
                  <span>Browse all founders</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {summary.recommendedFounders.map(({ founder, startup, match }) => (
                  <div
                    key={founder.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <Link
                            to={`/app/founders/${founder.id}`}
                            className="font-display text-base font-semibold text-slate-900 hover:text-indigo-700"
                          >
                            {founder.name}
                          </Link>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {founder.role} · {startup.name} · {startup.location}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums shrink-0">
                          {match.overallScore}% match
                        </span>
                      </div>
                      <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                        <strong className="font-medium text-slate-800">Why this match:</strong>{' '}
                        {match.explanation}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                      <span className="text-slate-500">
                        {match.matchingSkills.length > 0
                          ? `Shared: ${match.matchingSkills.slice(0, 3).join(' · ')}`
                          : startup.industry}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <Link
                          to={`/app/founders/${founder.id}`}
                          className="font-medium text-slate-700 hover:text-slate-900"
                        >
                          Profile
                        </Link>
                        <Link
                          to={`/app/emails/new?founderId=${founder.id}`}
                          className="font-medium text-indigo-700 hover:underline"
                        >
                          Generate email
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Outreach & Search Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Recent Outreach
                  </h2>
                  <Link
                    to="/app/outreach"
                    className="text-xs font-medium text-indigo-700 hover:underline"
                  >
                    Open tracker
                  </Link>
                </div>

                {summary.recentOutreach.length === 0 ? (
                  <EmptyState
                    icon={<Send className="h-5 w-5" />}
                    title="No outreach drafts yet"
                    description="Select a matching founder from Discovery to generate a grounded cold email draft and start tracking follow-ups."
                    action={
                      <Link
                        to="/app/discover"
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        Find a founder
                      </Link>
                    }
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="divide-y divide-slate-100">
                      {summary.recentOutreach.map((item) => (
                        <div
                          key={item.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {item.subject}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              {item.founder?.name || 'Founder'} · {item.startup?.name || 'Startup'} ·{' '}
                              <span className="capitalize">
                                {item.status.replace(/_/g, ' ')}
                              </span>
                            </p>
                          </div>
                          <Link
                            to="/app/outreach"
                            className="text-xs font-medium text-indigo-700 hover:underline whitespace-nowrap shrink-0"
                          >
                            Manage
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Recent Searches
                </h2>
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                  {summary.searchHistory.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Your recent founder searches will appear here.
                    </p>
                  ) : (
                    summary.searchHistory.map((h) => (
                      <Link
                        key={h.id}
                        to={`/app/discover?search=${encodeURIComponent(h.query)}`}
                        className="block rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 hover:bg-slate-100 transition-colors"
                      >
                        <p className="text-xs font-medium text-slate-800 truncate">
                          {h.query || 'Filtered discovery'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {Object.entries(h.filters)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ') || 'All filters'}
                        </p>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
