import { useEffect, useState } from 'react';

interface CommaListInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

export function parseCommaList(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

export function CommaListInput({
  value,
  onChange,
  placeholder,
  className = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm',
  id,
  'aria-label': ariaLabel,
}: CommaListInputProps) {
  const [raw, setRaw] = useState(() => value.join(', '));

  const externalKey = value.join(', ');
  const currentParsedKey = parseCommaList(raw).join(', ');

  useEffect(() => {
    if (externalKey !== currentParsedKey) {
      setRaw(externalKey);
    }
    // Only resync local text if external array changed independently of current input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalKey]);

  return (
    <input
      id={id}
      type="text"
      aria-label={ariaLabel}
      value={raw}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setRaw(nextRaw);
        onChange(parseCommaList(nextRaw));
      }}
      onBlur={() => {
        const parsed = parseCommaList(raw);
        setRaw(parsed.join(', '));
        onChange(parsed);
      }}
      placeholder={placeholder}
      className={className}
    />
  );
}
