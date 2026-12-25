import type {
  CoverageStats,
  Facets,
  Institution,
  InstitutionSummary,
  SearchResponse,
  SourceInfo,
} from '../../shared/types';

export interface MetaResponse {
  app: string;
  version: string;
  generatedAt: string;
  coverage: CoverageStats;
  sources: SourceInfo[];
}

export interface SearchParams {
  q?: string;
  scope?: 'university' | 'education' | 'all';
  country?: string;
  region?: string;
  degree?: string;
  language?: string;
  mode?: string;
  subject?: string;
  fees?: string;
  profile?: string;
  kind?: string;
  tag?: string;
  /** Modeled annual living-cost bounds in USD. */
  minCost?: number | string;
  maxCost?: number | string;
  page?: number;
  pageSize?: number;
  sort?: string;
}

export interface FxResponse {
  meta: { date: string; base: string; note: string };
  ratesPerUsd: Record<string, number>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail?: string;
  readonly isNetworkError: boolean;

  constructor(message: string, options: { status?: number; detail?: string; network?: boolean } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.detail = options.detail;
    this.isNetworkError = options.network ?? false;
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 15_000): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  // Combine the caller's signal with our timeout signal instead of silently
  // dropping one of them (the previous implementation overwrote it).
  const externalSignal = init.signal ?? undefined;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
    let body: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }
    if (!response.ok) {
      const payload = body as { error?: string; detail?: string } | null;
      throw new ApiError(payload?.error ?? `Request failed (${response.status}).`, {
        status: response.status,
        detail: payload?.detail,
      });
    }
    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('The request took too long. Check your connection and try again.', {
        network: true,
      });
    }
    if (externalSignal?.aborted) {
      throw new ApiError('Request cancelled.', { network: true });
    }
    throw new ApiError(
      'Could not reach UniScope. If you are offline, only saved snapshots are available.',
      { network: true },
    );
  } finally {
    window.clearTimeout(timeout);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

/* ------------------------- response sanitizers ------------------------- *
 * A single malformed record in a list must never crash the whole page:
 * summaries are filtered/coerced here, and detail payloads are checked for
 * the fields the profile view dereferences unconditionally.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

export function sanitizeSummary(value: unknown): InstitutionSummary | null {
  if (!isRecord(value)) return null;
  const country = isRecord(value.country) ? value.country : {};
  const id = typeof value.id === 'string' ? value.id : '';
  const name = typeof value.name === 'string' ? value.name : '';
  const code = typeof country.code === 'string' ? country.code : '';
  if (!id || !name || !/^[A-Z]{2}$/.test(code)) return null;
  const programs = isRecord(value.programs) ? value.programs : {};
  return {
    ...(value as unknown as InstitutionSummary),
    id,
    name,
    country: { code, name: typeof country.name === 'string' && country.name ? country.name : code },
    region: (value.region as InstitutionSummary['region']) ?? 'Other',
    city: typeof value.city === 'string' ? value.city : null,
    website: typeof value.website === 'string' ? value.website : null,
    scope: value.scope === 'education' ? 'education' : 'university',
    verificationLevel: value.verificationLevel === 'source-checked' ? 'source-checked' : 'directory-only',
    programs: {
      count: typeof programs.count === 'number' ? programs.count : 0,
      degreeLevels: Array.isArray(programs.degreeLevels) ? (programs.degreeLevels as InstitutionSummary['programs']['degreeLevels']) : [],
      languages: Array.isArray(programs.languages) ? (programs.languages as string[]) : [],
      subjects: Array.isArray(programs.subjects) ? (programs.subjects as string[]) : [],
    },
    hasFeeFacts: value.hasFeeFacts === true,
    hasRecognition: value.hasRecognition === true,
    matchedOn: typeof value.matchedOn === 'string' ? value.matchedOn : null,
  };
}

export function sanitizeSearchResponse(value: unknown): SearchResponse {
  const raw = isRecord(value) ? value : {};
  const items = Array.isArray(raw.items)
    ? raw.items.map(sanitizeSummary).filter((item): item is InstitutionSummary => Boolean(item))
    : [];
  const withheld = isRecord(raw.withheld) ? raw.withheld : {};
  const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  return {
    query: typeof raw.query === 'string' ? raw.query : '',
    page: Math.max(1, num(raw.page, 1)),
    pageSize: Math.max(1, num(raw.pageSize, items.length || 20)),
    total: num(raw.total, items.length),
    pageCount: Math.max(1, num(raw.pageCount, 1)),
    items,
    scopeCounts: {
      university: num(isRecord(raw.scopeCounts) ? raw.scopeCounts.university : undefined),
      education: num(isRecord(raw.scopeCounts) ? raw.scopeCounts.education : undefined),
    },
    withheld: {
      programDataUnknown: num(withheld.programDataUnknown),
      feeDataUnknown: num(withheld.feeDataUnknown),
      languageUnknown: num(withheld.languageUnknown),
      costDataUnknown: num(withheld.costDataUnknown),
    },
    notices: Array.isArray(raw.notices) ? raw.notices.filter((n): n is string => typeof n === 'string') : [],
  };
}

export function sanitizeInstitutionPayload(value: unknown): { institution: Institution; summary: InstitutionSummary } {
  if (!isRecord(value) || !isRecord(value.institution)) {
    throw new ApiError('The profile payload was malformed. Please try again.', { status: 502 });
  }
  const summary = sanitizeSummary(value.summary);
  if (!summary) throw new ApiError('The profile summary was malformed. Please try again.', { status: 502 });
  return { institution: value.institution as unknown as Institution, summary };
}

export function searchPath(params: SearchParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    query.set(key, String(value));
  }
  return `/api/search?${query.toString()}`;
}

export const api = {
  async search(params: SearchParams, signal?: AbortSignal): Promise<SearchResponse> {
    const raw = await request<unknown>(searchPath(params), signal ? { signal } : {});
    return sanitizeSearchResponse(raw);
  },
  async institution(id: string): Promise<{ institution: Institution; summary: InstitutionSummary }> {
    return sanitizeInstitutionPayload(await request<unknown>(`/api/institutions/${encodeURIComponent(id)}`));
  },
  async compare(ids: string[]): Promise<{ items: Array<{ institution: Institution; summary: InstitutionSummary }> }> {
    const raw = await request<unknown>(`/api/compare?ids=${encodeURIComponent(ids.join(','))}`);
    const items = isRecord(raw) && Array.isArray(raw.items) ? raw.items : [];
    return {
      items: items
        .map((item) => {
          try {
            return sanitizeInstitutionPayload(item);
          } catch {
            return null;
          }
        })
        .filter((item): item is { institution: Institution; summary: InstitutionSummary } => Boolean(item)),
    };
  },
  fx(): Promise<FxResponse> {
    return request<FxResponse>('/api/fx');
  },
  facets(): Promise<Facets> {
    return request('/api/facets');
  },
  coverage(): Promise<CoverageStats> {
    return request('/api/coverage');
  },
  meta(): Promise<MetaResponse> {
    return request('/api/meta');
  },
  sources(): Promise<{ sources: SourceInfo[] }> {
    return request('/api/sources');
  },
  report(input: {
    issueType: string;
    field: string;
    details: string;
    institutionId?: string | null;
    pageUrl?: string | null;
    sourceUrl?: string | null;
    email?: string | null;
    website?: string;
  }): Promise<{ ok: boolean; reference?: string }> {
    return request('/api/reports', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  adminSessionStatus(): Promise<{ configured: boolean; authenticated: boolean }> {
    return request('/api/admin/session');
  },
  adminLogin(token: string): Promise<{ ok: boolean }> {
    return request('/api/admin/session', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },
  adminLogout(): Promise<{ ok: boolean }> {
    return request('/api/admin/session', { method: 'DELETE' });
  },
  adminReports(): Promise<{ reports: AdminReport[] }> {
    return request('/api/admin/reports');
  },
  adminUpdateReport(id: string, status: string): Promise<{ report: AdminReport }> {
    return request(`/api/admin/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};

export interface AdminReport {
  id: string;
  createdAt: string;
  status: 'new' | 'reviewing' | 'resolved' | 'rejected';
  issueType: string;
  field: string;
  details: string;
  institutionId: string | null;
  institutionName: string | null;
  pageUrl: string | null;
  sourceUrl: string | null;
  email: string | null;
}
