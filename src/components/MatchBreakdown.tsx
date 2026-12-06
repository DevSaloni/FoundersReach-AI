import type { MatchResult } from '../types';

interface MatchBreakdownProps {
  match: MatchResult;
  compact?: boolean;
}

export function MatchBreakdown({ match, compact = false }: MatchBreakdownProps) {
  const rows: Array<{ key: keyof MatchResult['factors']; label: string; weight: number }> = [
    { key: 'skills', label: 'Technical skills', weight: match.weightsUsed.skills },
    { key: 'industry', label: 'Industry alignment', weight: match.weightsUsed.industry },
    { key: 'location', label: 'Location preference', weight: match.weightsUsed.location },
    { key: 'role', label: 'Role compatibility', weight: match.weightsUsed.role },
    { key: 'stage', label: 'Startup stage', weight: match.weightsUsed.stage },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
        <div>
          <p className="text-xs font-medium text-slate-500">Overall Compatibility Score</p>
          <p className="mt-1 text-sm text-slate-700 leading-relaxed">{match.explanation}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="font-display text-2xl font-bold text-indigo-700 tabular-nums">
            {match.overallScore}%
          </span>
        </div>
      </div>

      <div className={`grid ${compact ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3'}`}>
        {rows.map((row) => {
          const score = match.factors[row.key];
          const weightedPts = Math.round(((score * row.weight) / 100) * 10) / 10;
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-slate-700 font-medium">
                  {row.label} <span className="text-slate-400">({row.weight}%)</span>
                </span>
                <span className="font-mono text-slate-800 tabular-nums whitespace-nowrap">
                  {score}% <span className="text-slate-400">(+{weightedPts}/{row.weight})</span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${score}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {match.missingFieldNotes && match.missingFieldNotes.length > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
          <p className="font-medium">Factors with Missing or Neutral Data</p>
          <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
            {match.missingFieldNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {!compact ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
          <div>
            <p className="font-medium text-slate-700 mb-1">Matching Skills</p>
            <p className="text-slate-600 leading-relaxed">
              {match.matchingSkills.length > 0
                ? match.matchingSkills.join(' · ')
                : 'No direct stack overlap recorded yet'}
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-700 mb-1">Unmatched Startup Technologies</p>
            <p className="text-slate-600 leading-relaxed">
              {match.missingSkills.length > 0
                ? match.missingSkills.join(' · ')
                : 'All listed technologies match your profile'}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
