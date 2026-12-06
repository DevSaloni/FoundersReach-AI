export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="7" fill="#4F46E5" />
        <path
          d="M8.5 19.5V8.5H18.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 14H15.5"
          stroke="#C7D2FE"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="19" cy="18.5" r="2.2" fill="#FFFFFF" />
      </svg>
      <span className="font-display text-base font-bold tracking-tight text-slate-900">
        FoundersReach AI
      </span>
    </span>
  );
}
