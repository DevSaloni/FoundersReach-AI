import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  ExternalLink,
  Mail,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { EmptyState } from '../components/EmptyState';
import { CardSkeletonGrid } from '../components/SkeletonLoader';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { DiscoveryItem } from '../types';

export function DiscoveryPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [industry, setIndustry] = useState(searchParams.get('industry') || '');
  const [location, setLocation] = useState(searchParams.get('location') || '');
  const [stage, setStage] = useState(searchParams.get('stage') || '');
  const [role, setRole] = useState(searchParams.get('role') || '');
  const [companyType, setCompanyType] = useState(searchParams.get('companyType') || '');
  const [savedOnly, setSavedOnly] = useState(false);
  const [sort, setSort] = useState<'match' | 'startup' | 'location'>('match');

  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [facets, setFacets] = useState<{
    industries: string[];
    locations: string[];
    stages: string[];
    companyTypes: string[];
    roles: string[];
  }>({ industries: [], locations: [], stages: [], companyTypes: [], roles: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFounders = useCallback(
    async (recordHistory = false) => {
      setLoading(true);
      setError('');
      try {
        const res = await api.discoverFounders({
          search,
          industry,
          location,
          stage,
          role,
          companyType,
          savedOnly: savedOnly ? 'true' : '',
          sort,
          recordSearch: recordHistory ? 'true' : '',
        });
        setItems(res.items);
        setFacets(res.facets);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load founders.');
      } finally {
        setLoading(false);
      }
    },
    [search, industry, location, stage, role, companyType, savedOnly, sort],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFounders(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [loadFounders]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (industry) next.set('industry', industry);
    if (location) next.set('location', location);
    setSearchParams(next);
    loadFounders(true);
  };

  const handleToggleSave = async (founderId: string) => {
    try {
      const res = await api.toggleSaveFounder(founderId);
      setItems((prev) =>
        prev.map((item) =>
          item.founder.id === founderId ? { ...item, isSaved: res.saved } : item,
        ),
      );
      showToast(res.saved ? 'Founder saved to your shortlist.' : 'Founder removed from saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update saved state.', 'error');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setIndustry('');
    setLocation('');
    setStage('');
    setRole('');
    setCompanyType('');
    setSavedOnly(false);
    setSort('match');
    setSearchParams({});
  };

  return (
    <AppShell
      breadcrumbs={[{ label: 'Discover Founders' }]}
      actions={
        <button
          type="button"
          onClick={() => setSavedOnly((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            savedOnly
              ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>{savedOnly ? 'Showing Saved' : 'Saved Founders'}</span>
        </button>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Startup &amp; Founder Discovery
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Search and filter curated Indian startups ranked against your profile and preferences.
            </p>
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {items.length} founder{items.length === 1 ? '' : 's'} shown
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <form
          onSubmit={handleSearchSubmit}
          className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search startup name, founder, industry, city, or skill (e.g. TypeScript, Go, GenAI)"
                className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
            >
              Search
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
            <select
              aria-label="Filter by industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All industries</option>
              {facets.industries.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All locations</option>
              {facets.locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by startup stage"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All stages</option>
              {facets.stages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All roles</option>
              {facets.roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by company type"
              value={companyType}
              onChange={(e) => setCompanyType(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All company types</option>
              {facets.companyTypes.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort results"
              value={sort}
              onChange={(e) => setSort(e.target.value as 'match' | 'startup' | 'location')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="match">Sort: Highest match</option>
              <option value="startup">Sort: Startup name</option>
              <option value="location">Sort: Location</option>
            </select>
          </div>
        </form>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        ) : null}

        {loading ? (
          <CardSkeletonGrid count={6} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<SlidersHorizontal className="h-5 w-5" />}
            title="No matching founders found"
            description="Try broadening your industry, location, or stage filters to view more startups from the curated Indian database."
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Reset all filters
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map(({ founder, startup, match, isSaved }) => (
              <article
                key={founder.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/app/founders/${founder.id}`}
                          className="font-display text-base font-semibold text-slate-900 hover:text-indigo-700 truncate"
                        >
                          {founder.name}
                        </Link>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {founder.role} · <strong className="text-slate-800">{startup.name}</strong>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-mono text-base font-bold text-indigo-700 tabular-nums">
                        {match.overallScore}%
                      </span>
                      <p className="text-[11px] text-slate-400">Match</p>
                    </div>
                  </div>

                  {/* Unboxed metadata with typographic separators */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{startup.industry}</span>
                    <span aria-hidden="true">·</span>
                    <span>{startup.location}</span>
                    <span aria-hidden="true">·</span>
                    <span>{startup.startupStage}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {founder.publicEmail
                        ? `Email: ${founder.verificationStatus.replace(/_/g, ' ')}`
                        : 'Email: Not published'}
                    </span>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                    {startup.description}
                  </p>

                  <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                    <p className="font-medium text-slate-900">Why this match?</p>
                    <p className="leading-relaxed">{match.explanation}</p>
                    {match.matchingSkills.length > 0 ? (
                      <p className="text-slate-600 pt-0.5">
                        Matching stack: {match.matchingSkills.join(' · ')}
                      </p>
                    ) : null}
                    {match.missingSkills.length > 0 ? (
                      <p className="text-slate-500">
                        Unmatched stack ({match.missingSkills.length}): {match.missingSkills.slice(0, 4).join(' · ')}
                        {match.missingSkills.length > 4 ? '…' : ''}
                      </p>
                    ) : null}
                    {match.missingFieldNotes && match.missingFieldNotes.length > 0 ? (
                      <p className="text-amber-800 pt-0.5">
                        Neutral/missing inputs: {match.missingFieldNotes[0]}{' '}
                        <Link to="/app/profile" className="underline font-medium">
                          Update profile
                        </Link>
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    {startup.website ? (
                      <a
                        href={startup.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        <span>Website</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    {founder.linkedinUrl ? (
                      <a
                        href={founder.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        <span>LinkedIn</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span>LinkedIn: Not available</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleSave(founder.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        isSaved
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                    <Link
                      to={`/app/founders/${founder.id}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      View profile
                    </Link>
                    <Link
                      to={`/app/emails/new?founderId=${founder.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Generate email</span>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
