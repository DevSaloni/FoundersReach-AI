import type {
  DashboardSummary,
  DiscoveryItem,
  EmailPurpose,
  EmailVerificationResult,
  FounderRecord,
  MatchResult,
  OutreachItem,
  OutreachStatus,
  SafeUser,
  StartupRecord,
  SystemStatus,
  UserPreferences,
  UserProfile,
} from '../types';

function normalizeApiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    }
  } catch {
    // Fall back to same-origin relative /api routes if VITE_API_URL is malformed
  }
  return '';
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL);

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'FoundersReach');
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(buildApiUrl(path), {
    ...options,
    credentials: 'include',
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errorMsg = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { error?: string };
      if (data.error) errorMsg = data.error;
    }
    throw new Error(errorMsg);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export const api = {
  // System & Auth
  getSystemStatus: () => request<SystemStatus>('/api/auth/status'),
  signup: (payload: { name: string; email: string; password: string }) =>
    request<{
      token: string;
      user: SafeUser;
      verificationEmailSent: boolean;
      verificationNotice: string;
    }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: SafeUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loginDemo: () =>
    request<{ token: string; user: SafeUser }>('/api/auth/demo', {
      method: 'POST',
    }),
  requestEmailVerification: () =>
    request<{
      ok?: boolean;
      alreadyVerified?: boolean;
      message: string;
      user: SafeUser;
    }>('/api/auth/request-verification', {
      method: 'POST',
    }),
  verifyAccountEmail: (code: string) =>
    request<{
      verified: boolean;
      message?: string;
      user: SafeUser;
    }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  getMe: () => request<{ user: SafeUser }>('/api/auth/me'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Profile & Resume
  updateProfile: (payload: {
    profile?: Partial<UserProfile>;
    preferences?: Partial<UserPreferences>;
  }) =>
    request<{ user: SafeUser }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  parseResumeText: (rawText: string, fileName?: string) =>
    request<{ rawText: string; extracted: UserProfile; warnings: string[] }>(
      '/api/resume/parse-text',
      {
        method: 'POST',
        body: JSON.stringify({ rawText, fileName }),
      },
    ),

  uploadResumePdf: async (
    file: File,
    onProgress?: (progress: {
      percent: number;
      stage?: string;
      message: string;
      page?: number;
      totalPages?: number;
    }) => void,
  ): Promise<{
    rawText: string;
    extracted: UserProfile;
    warnings: string[];
    extractionMethod?: 'pdf_text' | 'ocr' | 'hybrid';
    ocrUsed?: boolean;
    totalPages?: number;
    pagesProcessed?: number;
    ocrPagesCount?: number;
  }> => {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      throw new Error('Unsupported file type. Please choose a PDF resume (.pdf).');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('File exceeds the 5 MB maximum upload size.');
    }

    onProgress?.({
      percent: 8,
      stage: 'uploading',
      message: 'Uploading PDF resume...',
    });

    const headers = new Headers();
    headers.set('X-Requested-With', 'FoundersReach');
    if (inMemoryAuthToken) {
      headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
    }
    headers.set('Accept', 'application/x-ndjson, application/json');

    const formData = new FormData();
    formData.append('resume', file);

    const res = await fetch(buildApiUrl('/api/resume/parse?stream=true'), {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      let errorMsg = `Upload failed (${res.status})`;
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { error?: string };
        if (data.error) errorMsg = data.error;
      }
      throw new Error(errorMsg);
    }

    if (contentType.includes('application/json')) {
      return (await res.json()) as {
        rawText: string;
        extracted: UserProfile;
        warnings: string[];
        extractionMethod?: 'pdf_text' | 'ocr' | 'hybrid';
        ocrUsed?: boolean;
        totalPages?: number;
        pagesProcessed?: number;
        ocrPagesCount?: number;
      };
    }

    if (!res.body) {
      throw new Error('Server response stream was empty while parsing PDF.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: {
      rawText: string;
      extracted: UserProfile;
      warnings: string[];
      extractionMethod?: 'pdf_text' | 'ocr' | 'hybrid';
      ocrUsed?: boolean;
      totalPages?: number;
      pagesProcessed?: number;
      ocrPagesCount?: number;
    } | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const evt = JSON.parse(trimmed) as {
          type?: string;
          percent?: number;
          stage?: string;
          message?: string;
          page?: number;
          totalPages?: number;
          error?: string;
          data?: {
            rawText: string;
            extracted: UserProfile;
            warnings: string[];
            extractionMethod?: 'pdf_text' | 'ocr' | 'hybrid';
            ocrUsed?: boolean;
            totalPages?: number;
            pagesProcessed?: number;
            ocrPagesCount?: number;
          };
        };

        if (evt.type === 'progress') {
          onProgress?.({
            percent: evt.percent ?? 20,
            stage: evt.stage,
            message: evt.message || 'Processing PDF...',
            page: evt.page,
            totalPages: evt.totalPages,
          });
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'PDF extraction failed.');
        } else if (evt.type === 'result' && evt.data) {
          finalResult = evt.data;
        }
      }
    }

    if (buffer.trim()) {
      const evt = JSON.parse(buffer.trim()) as {
        type?: string;
        error?: string;
        data?: {
          rawText: string;
          extracted: UserProfile;
          warnings: string[];
          extractionMethod?: 'pdf_text' | 'ocr' | 'hybrid';
          ocrUsed?: boolean;
          totalPages?: number;
          pagesProcessed?: number;
          ocrPagesCount?: number;
        };
      };
      if (evt.type === 'error') {
        throw new Error(evt.error || 'PDF extraction failed.');
      }
      if (evt.type === 'result' && evt.data) {
        finalResult = evt.data;
      }
    }

    if (!finalResult || !finalResult.extracted) {
      throw new Error('Unexpected server response while extracting resume text.');
    }

    return finalResult;
  },

  // Dashboard
  getDashboardSummary: () => request<DashboardSummary>('/api/dashboard/summary'),

  // Founders & Discovery
  discoverFounders: (params: Record<string, string>) => {
    const search = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== ''),
    ).toString();
    return request<{
      items: DiscoveryItem[];
      total: number;
      facets: {
        industries: string[];
        locations: string[];
        stages: string[];
        companyTypes: string[];
        roles: string[];
      };
    }>(`/api/founders${search ? `?${search}` : ''}`);
  },
  getFounderDetail: (id: string) =>
    request<{
      founder: FounderRecord;
      startup: StartupRecord;
      match: MatchResult;
      isSaved: boolean;
      outreach: OutreachItem[];
      coFounders: FounderRecord[];
    }>(`/api/founders/${encodeURIComponent(id)}`),
  toggleSaveFounder: (founderId: string) =>
    request<{ saved: boolean }>('/api/founders/saved/toggle', {
      method: 'POST',
      body: JSON.stringify({ founderId }),
    }),
  createFounder: (payload: Partial<FounderRecord>) =>
    request<{ founder: FounderRecord }>('/api/founders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFounder: (id: string, payload: Partial<FounderRecord>) =>
    request<{ founder: FounderRecord }>(`/api/founders/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  verifyFounderEmail: (id: string, payload: { email?: string; emailSource?: string }) =>
    request<{ verification: EmailVerificationResult; founder: FounderRecord }>(
      `/api/founders/${encodeURIComponent(id)}/verify-email`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  verifyStandaloneEmail: (email: string) =>
    request<EmailVerificationResult>('/api/founders/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  // Startups & CSV
  listStartups: (params: Record<string, string> = {}) => {
    const search = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== ''),
    ).toString();
    return request<{ startups: StartupRecord[]; total: number }>(
      `/api/startups${search ? `?${search}` : ''}`,
    );
  },
  createStartup: (payload: Record<string, unknown>) =>
    request<{ startup: StartupRecord; founder: FounderRecord | null }>('/api/startups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStartup: (id: string, payload: Record<string, unknown>) =>
    request<{ startup: StartupRecord }>(`/api/startups/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  importStartupsCsv: (csvContent: string) =>
    request<{
      startupsAdded: number;
      foundersAdded: number;
      skipped: number;
      totalRowsProcessed: number;
    }>('/api/startups/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csvContent }),
    }),
  exportStartupsCsv: () => request<string>('/api/startups/export-csv'),

  // Outreach & Email Generator
  listOutreach: () =>
    request<{ outreach: OutreachItem[]; smtpConfigured: boolean }>('/api/outreach'),
  getOutreach: (id: string) =>
    request<{ outreach: OutreachItem; match: MatchResult | null }>(
      `/api/outreach/${encodeURIComponent(id)}`,
    ),
  generateEmail: (payload: {
    founderId: string;
    purpose: EmailPurpose;
    provider?: 'auto' | 'template' | 'gemini' | 'ollama';
  }) =>
    request<{
      subject: string;
      body: string;
      provider: 'template' | 'gemini' | 'ollama';
      note: string;
      founder: FounderRecord;
      startup: StartupRecord;
      match: MatchResult;
      purpose: EmailPurpose;
    }>('/api/outreach/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  saveOutreach: (payload: {
    founderId: string;
    purpose: EmailPurpose;
    subject: string;
    body: string;
    status?: OutreachStatus;
    followUpDate?: string | null;
    generationProvider?: 'template' | 'gemini' | 'ollama';
  }) =>
    request<{ outreach: OutreachItem }>('/api/outreach', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOutreach: (
    id: string,
    payload: Partial<{
      subject: string;
      body: string;
      status: OutreachStatus;
      followUpDate: string | null;
      purpose: EmailPurpose;
    }>,
  ) =>
    request<{ outreach: OutreachItem }>(`/api/outreach/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteOutreach: (id: string) =>
    request<{ ok: boolean }>(`/api/outreach/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  testSendOutreach: (
    id: string,
    payload: {
      testRecipientEmail?: string;
      confirmed: boolean;
      subject: string;
      body: string;
      followUpDate?: string | null;
    },
  ) =>
    request<{
      result: {
        delivered: boolean;
        mode: 'smtp';
        recipientEmail: string;
        sentAt: string;
        message: string;
      };
      outreach: OutreachItem;
    }>(`/api/outreach/${encodeURIComponent(id)}/test-send`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
