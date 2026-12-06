import type { FounderRecord, StartupRecord } from '../types.ts';

export function parseCsvRows(csvContent: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvContent.length; i += 1) {
    const ch = csvContent[i];
    const next = csvContent[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = row[c] ?? '';
    }
    records.push(obj);
  }
  return records;
}

function escapeCsvCell(value: string | null | undefined): string {
  const raw = value ?? '';
  const safe = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportStartupsToCsv(
  startups: StartupRecord[],
  founders: FounderRecord[],
): string {
  const headers = [
    'name',
    'website',
    'description',
    'industry',
    'location',
    'startupStage',
    'companyType',
    'technologies',
    'hiringRoles',
    'sourceUrls',
    'dataOrigin',
    'founderName',
    'founderRole',
    'founderBackground',
    'founderLinkedinUrl',
    'founderPublicEmail',
    'emailSource',
    'verificationStatus',
  ];

  const lines: string[] = [headers.join(',')];

  for (const startup of startups) {
    const companyFounders = founders.filter((f) => f.companyId === startup.id);
    if (companyFounders.length === 0) {
      lines.push(
        [
          startup.name,
          startup.website,
          startup.description,
          startup.industry,
          startup.location,
          startup.startupStage,
          startup.companyType,
          startup.technologies.join('|'),
          startup.hiringRoles.join('|'),
          startup.sourceUrls.join('|'),
          startup.dataOrigin,
          '',
          '',
          '',
          '',
          '',
          '',
          'not_checked',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    } else {
      for (const founder of companyFounders) {
        lines.push(
          [
            startup.name,
            startup.website,
            startup.description,
            startup.industry,
            startup.location,
            startup.startupStage,
            startup.companyType,
            startup.technologies.join('|'),
            startup.hiringRoles.join('|'),
            startup.sourceUrls.join('|'),
            startup.dataOrigin,
            founder.name,
            founder.role,
            founder.background,
            founder.linkedinUrl,
            founder.publicEmail,
            founder.emailSource,
            founder.verificationStatus,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }
    }
  }

  return lines.join('\n');
}
