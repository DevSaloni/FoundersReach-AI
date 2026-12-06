import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Database,
  FileSearch,
  MailCheck,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function LandingPage() {
  const { user, loginDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleTryDemo = async () => {
    try {
      await loginDemo();
      showToast('Signed in with demo developer profile (Priya Sharma).', 'success');
      navigate('/app/dashboard');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start demo session.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <Logo />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#product"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Product
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#features"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#about"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
          </nav>

          <div className="shrink-0">
            <Link
              to={user ? '/app/dashboard' : '/auth'}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{user ? 'Open workspace' : 'Start discovering'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="product" className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 lg:py-20">
          <div className="max-w-3xl">
            <p className="text-sm font-medium text-indigo-700">
              Your skills. The right founders. Better opportunities.
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Find the founders worth talking to.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              FoundersReach AI helps software engineers and students in India turn a PDF resume
              into ranked startup founder matches, inspect why each company fits their stack, draft
              concise grounded cold emails, and track outreach in one workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={user ? '/app/discover' : '/auth'}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Start discovering</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>See how it works</span>
              </a>
              {!user ? (
                <button
                  type="button"
                  onClick={handleTryDemo}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Try Demo Account</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Product Dashboard Preview */}
          <div className="mt-12 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-5">
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
                <span className="font-medium text-slate-700">
                  Illustrative Example Preview — Sample Discovery &amp; Match Breakdown
                </span>
                <span className="font-mono tabular-nums">28 curated Indian startups</span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {/* Left preview column: ranked founder cards */}
                <div className="lg:col-span-7 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      Top Matches for TypeScript · React · Node.js
                    </h2>
                    <span className="text-xs text-slate-500">Sorted by weighted score</span>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {[
                      {
                        founder: 'Karan Vaidya',
                        role: 'Co-founder & CEO',
                        startup: 'Composio',
                        meta: 'Developer Tools · Bengaluru · Seed',
                        score: 91,
                        reason:
                          'Strong match because your TypeScript, React, and Node.js skills align with Composio’s agent tooling stack.',
                      },
                      {
                        founder: 'Vaibhavi Gangwar',
                        role: 'Co-founder & CEO',
                        startup: 'Maxim AI',
                        meta: 'Generative AI · Bengaluru · Seed',
                        score: 86,
                        reason:
                          'Matches your TypeScript, React, and PostgreSQL experience along with Seed stage preference.',
                      },
                      {
                        founder: 'Sachin Jain',
                        role: 'Founder & CEO',
                        startup: 'Requestly',
                        meta: 'Developer Tools · Delhi NCR · Seed',
                        score: 79,
                        reason:
                          'Matches your frontend/full-stack React and Node.js stack in Developer Tools.',
                      },
                    ].map((row) => (
                      <div key={row.startup} className="p-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <span>{row.founder}</span>
                            <span className="text-slate-400 font-normal">·</span>
                            <span className="text-indigo-700">{row.startup}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {row.role} · {row.meta}
                          </p>
                          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                            {row.reason}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                            {row.score}%
                          </span>
                          <p className="text-[11px] text-slate-400">Match</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right preview column: factor weights + email draft */}
                <div className="lg:col-span-5 p-5 bg-slate-50/40 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Transparent Scoring Weights
                    </h3>
                    <div className="mt-3 space-y-2 text-xs">
                      {[
                        ['Technical skills compatibility', '40%'],
                        ['Industry alignment', '25%'],
                        ['Location preference', '15%'],
                        ['Role compatibility', '10%'],
                        ['Startup stage preference', '10%'],
                      ].map(([label, weight]) => (
                        <div key={label} className="flex items-center justify-between text-slate-600">
                          <span>{label}</span>
                          <span className="font-mono font-medium text-slate-900 tabular-nums">
                            {weight}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-4">
                    <p className="text-xs font-medium text-slate-500">
                      Grounded Outreach Draft Preview
                    </p>
                    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3.5 text-xs text-slate-700 space-y-2 leading-relaxed">
                      <p className="font-medium text-slate-900">
                        Subject: Full-stack developer interested in Composio agent integrations
                      </p>
                      <p>
                        Hi Karan, I came across Composio while exploring developer tools enabling AI
                        agents to connect with enterprise APIs. Recently, I built an API Latency
                        Inspector in TypeScript and Node.js...
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three-Step Explanation */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            How FoundersReach AI works
          </h2>
          <p className="mt-2 text-base text-slate-600">
            A structured workflow from PDF resume extraction to tracked outreach—without fabricated
            claims or unverified contacts.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01. Parse & Verify Profile',
              title: 'Upload your PDF resume and edit every field',
              body: 'Server-side PDF parsing extracts real text and detects programming languages, frameworks, projects, and education. Nothing is guessed—you review and edit before saving.',
            },
            {
              step: '02. Weighted Founder Matching',
              title: 'Inspect scores backed by transparent rules',
              body: 'Each Indian startup is scored 0–100 across skills, industry, city, role, and stage. Every card explains exactly which skills matched and which are missing.',
            },
            {
              step: '03. Draft, Test-Send & Track',
              title: 'Generate concise emails and manage follow-ups',
              body: 'Draft outreach strictly grounded in your verified projects and company data. Test-send safely to your own inbox and track statuses across Table and Kanban views.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-medium text-indigo-700">{item.step}</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Sections */}
      <section id="features" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Built for real engineering job searches in India
            </h2>
            <p className="mt-2 text-base text-slate-600">
              Every module prioritizes data accuracy, explainable ranking, and safe outbound habits.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: FileSearch,
                title: 'Deterministic Resume Extraction',
                desc: 'Parses PDF resumes with pdfjs-dist, flags missing fields clearly, and lets you edit projects, internships, and stack lists.',
              },
              {
                icon: Compass,
                title: 'Curated Indian Startup Registry',
                desc: '28 real Indian startups across Bengaluru, Delhi NCR, Mumbai, Hyderabad, Chennai, and Pune with stored source URLs and CSV import/export.',
              },
              {
                icon: SlidersHorizontal,
                title: 'Configurable Matching Formula',
                desc: '40% skills, 25% industry, 15% location, 10% role, 10% stage—producing clear human-readable compatibility explanations.',
              },
              {
                icon: MailCheck,
                title: 'Zero-Hallucination Email Drafting',
                desc: 'Works offline with grounded deterministic templates (no paid API keys required), plus optional Gemini or local Ollama support.',
              },
              {
                icon: ShieldCheck,
                title: 'DNS MX Email Verification',
                desc: 'Validates syntax and runs real backend DNS MX lookups while clearly stating that MX presence does not verify an individual inbox.',
              },
              {
                icon: Database,
                title: 'Outreach Pipeline & Safe Mode',
                desc: 'Manage Draft, Ready, Test-Sent, Sent, Replied, and Follow-Up states in Table or Kanban views with safe test-send to your own email.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="rounded-xl border border-slate-200 bg-slate-50/50 p-6">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefits & About */}
      <section id="about" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Why candidates use FoundersReach AI instead of generic spreadsheets
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Cold outreach fails when applicants message the wrong stage, skip stack alignment, or
              send generic templates. FoundersReach AI keeps every claim tied to your actual
              projects and verified company facts.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
              >
                <span>Create free account</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleTryDemo}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <span>Explore with Demo Account</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            {[
              {
                title: 'No invented founder contacts',
                detail:
                  'Unavailable LinkedIn URLs and email addresses are kept null and displayed honestly as "Not available".',
              },
              {
                title: 'Works without paid AI or SMTP keys',
                detail:
                  'Deterministic matching, template drafting, and Safe Demo Mode ensure every core workflow runs out of the box.',
              },
              {
                title: 'Full data portability',
                detail:
                  'Import your own researched startup lists or export the entire curated directory as CSV at any time.',
              },
              {
                title: 'Transparent matching & email research',
                detail:
                  'Explains every compatibility factor honestly and verifies public company domains with live DNS MX lookups.',
              },
            ].map((b) => (
              <div key={b.title} className="flex items-start gap-3">
                <CheckCircle2 className="h-4 w-4 text-indigo-600 mt-1 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">{b.title}</p>
                  <p className="mt-0.5 text-sm text-slate-600">{b.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <Logo />
            <span>·</span>
            <span>Indian Startup Discovery &amp; Grounded Outreach</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#product" className="hover:text-slate-800">
              Product
            </a>
            <a href="#how-it-works" className="hover:text-slate-800">
              How it works
            </a>
            <a href="#features" className="hover:text-slate-800">
              Features
            </a>
            <Link to="/auth" className="hover:text-slate-800 font-medium text-indigo-700">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
