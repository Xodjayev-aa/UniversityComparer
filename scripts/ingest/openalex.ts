import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Institution, LineageRef, SourceInfo, SourceRef } from '../../shared/types';
import { canonicalDomain, foldText } from '../../shared/text';
import { inferKind, isClearlyNotUniversity, looksLikeUniversity } from './directory';
import { classificationFor } from '../../shared/lineage';

/**
 * OpenAlex institutions source.
 *
 * Why OpenAlex: ROR (education filter) + Hipo yield ~27k records. OpenAlex
 * indexes research-performing institutions worldwide (education, facilities,
 * government labs, nonprofits) with registry-reported hierarchy
 * (parent_institution, hierarchy_level, associated_institutions) and ROR
 * ids for cross-linking — that is what takes the directory past 100k while
 * providing real lineage instead of name guesses.
 *
 * The fetch is cursor-paginated (200/page), cached page-by-page under
 * data/build/.cache/openalex/, and safe to re-run. It is opt-in
 * (`npm run ingest -- --with-openalex`) because it is slow (hundreds of
 * requests) and needs outbound access to api.openalex.org.
 */

export const OPENALEX_API = 'https://api.openalex.org';
export const OPENALEX_TYPES_DEFAULT = ['education', 'facility', 'government', 'nonprofit'] as const;

export interface OpenAlexRef {
  id?: string | null;
  display_name?: string | null;
  ror?: string | null;
  type?: string | null;
}

export interface RawOpenAlexInstitution {
  id?: string | null;
  display_name?: string | null;
  display_name_alternatives?: string[] | null;
  alternative_names?: string[] | null;
  ror?: string | null;
  type?: string | null;
  hierarchy_level?: number | null;
  parent_institution?: OpenAlexRef | null;
  associated_institutions?: OpenAlexRef[] | null;
  country_code?: string | null;
  geo?: {
    city?: string | null;
    region_name?: string | null;
    country_code?: string | null;
    lat?: number | null;
    lng?: number | null;
  } | null;
  homepage_url?: string | null;
  domains?: string[] | null;
}

export interface OpenAlexMeta {
  retrievedAt: string;
  types: string[];
  count: number;
  complete: boolean;
}

export function openAlexSourceInfo(retrievedAt: string): SourceInfo {
  return {
    id: 'openalex',
    name: 'OpenAlex institutions',
    publisher: 'OpenAlex (OurResearch)',
    url: 'https://docs.openalex.org/api-entities/institutions',
    license: 'CC0 1.0 Universal (OpenAlex data)',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    retrievedAt,
    release: null,
    use: 'Discovery and lineage: institution names/alternatives, type, hierarchy level, parent and associated institutions, country/city/geo, homepage and ROR cross-reference.',
    limitations:
      'OpenAlex is a bibliographic index of research-performing institutions, not a university or accreditation register. ' +
      'Inclusion follows publication activity and OpenAlex curation; hierarchy levels and parents reflect OpenAlex modelling. ' +
      'Records are directory-level only: no programmes, fees, deadlines or accreditation are claimed.',
  };
}

export function openAlexSourceRef(raw: RawOpenAlexInstitution, retrievedAt: string): SourceRef {
  const suffix = raw.id ? raw.id.replace(/\/+$/, '').split('/').pop() : null;
  return {
    url: suffix ? `https://openalex.org/${suffix}` : 'https://openalex.org/institutions',
    title: 'OpenAlex institution record',
    publisher: 'OpenAlex (OurResearch)',
    retrievedAt,
    publishedAt: null,
    effectiveAt: 'OpenAlex institutions snapshot',
    license: 'CC0 1.0',
  };
}

function validHttp(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function rorUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return validHttp(trimmed);
  if (/^[\w-]+$/.test(trimmed)) return `https://ror.org/${trimmed}`;
  return null;
}

function openAlexSuffix(id: string): string {
  return (id.replace(/\/+$/, '').split('/').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function dedupeStrings(values: string[], limit = 30): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = foldText(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= limit) break;
  }
  return out;
}

function refOf(ref: OpenAlexRef | null | undefined): LineageRef {
  return {
    institutionId: null,
    name: ref?.display_name?.trim() || 'Related institution (OpenAlex)',
    rorId: rorUrl(ref?.ror),
    openAlexId: ref?.id ?? null,
  };
}

/** Normalize one raw OpenAlex institution. Returns null for unusable rows. */
export function normalizeOpenAlexInstitution(
  raw: RawOpenAlexInstitution,
  retrievedAt: string,
): Institution | null {
  const name = raw.display_name?.trim();
  const countryCode = (raw.geo?.country_code ?? raw.country_code ?? '').toUpperCase();
  if (!name || !/^[A-Z]{2}$/.test(countryCode) || !raw.id) return null;

  const suffix = openAlexSuffix(raw.id) || createHash('sha256').update(`${foldText(name)}|${countryCode}`).digest('hex').slice(0, 10);
  const id = `oa-${suffix}`.slice(0, 90);
  const ror = rorUrl(raw.ror);
  const homepage = validHttp(raw.homepage_url);
  const domains = dedupeStrings(
    [...(raw.domains ?? []), ...(homepage ? [canonicalDomain(homepage) ?? ''] : [])],
    20,
  );
  const alternatives = dedupeStrings(
    [...(raw.display_name_alternatives ?? []), ...(raw.alternative_names ?? [])].filter(
      (value) => foldText(value) !== foldText(name),
    ),
    30,
  );
  const type = (raw.type ?? '').toLowerCase();
  const uniLike = type === 'education' && looksLikeUniversity([name, ...alternatives]) && !isClearlyNotUniversity(name);
  const scope = uniLike ? 'university' : 'education';
  const parentRef = raw.parent_institution?.display_name ? refOf(raw.parent_institution) : null;
  const parentRorId = rorUrl(raw.parent_institution?.ror);
  const affiliated = (raw.associated_institutions ?? [])
    .filter((ref) => ref?.display_name && ref.id !== raw.id)
    .slice(0, 20)
    .map((ref) => refOf(ref));
  const city = raw.geo?.city?.trim() || null;
  const regionName = raw.geo?.region_name?.trim() || null;

  return {
    id,
    rorId: ror,
    domains,
    names: {
      primary: name,
      official: null,
      aliases: alternatives,
      localNames: [],
      formerNames: [],
    },
    country: { code: countryCode, name: countryCode },
    region: 'Other',
    locations: [
      {
        city,
        region: regionName,
        countryCode,
        countryName: countryCode,
        latitude: typeof raw.geo?.lat === 'number' ? raw.geo.lat : null,
        longitude: typeof raw.geo?.lng === 'number' ? raw.geo.lng : null,
        role: 'primary',
        source: 'openalex',
      },
    ],
    website: homepage,
    kind: inferKind(name),
    scope,
    listing: {
      hipo: false,
      ror: Boolean(ror),
      openalex: true,
      curated: false,
      scopeBasis: ror ? 'openalex-ror' : 'openalex',
      basisNote:
        type === 'education'
          ? 'OpenAlex education institution' + (uniLike ? ' with a university-like name (heuristic, not an official classification).' : ', not classified as a university.')
          : `OpenAlex ${type || 'research'} institution; kept in the broader education scope unless it is an education-type university.`,
    },
    established: null,
    languages: [],
    studyModes: [],
    campuses: [],
    recognition: [],
    programs: [],
    tuition: [],
    scholarships: [],
    admissions: { requirements: [], deadlines: [], links: [] },
    verification: {
      level: 'directory-only',
      lastCheckedAt: null,
      checkedFacts: 0,
      note: 'We have not read this institution’s official pages for this release. No programme, fee, deadline, scholarship or recognition facts are shown.',
    },
    sources: [openAlexSourceRef(raw, retrievedAt)],
    dataNotes: [
      'Directory record only. No official university page was checked for this release.',
      'OpenAlex is a research/bibliographic index, not a university or accreditation register.',
      ...(city ? [] : ['No city is recorded in the OpenAlex record for this institution.']),
    ],
    lineage: {
      parent: parentRef,
      parentRorId,
      systemName: parentRef ? parentRef.name : null,
      systemBasis: parentRef ? 'registry-reported' : null,
      classification: classificationFor({
        name,
        hierarchyLevel: typeof raw.hierarchy_level === 'number' ? raw.hierarchy_level : null,
        hasRegistryParent: Boolean(parentRef),
      }),
      branches: [],
      affiliated,
    },
  };
}

export interface OpenAlexMergeStats {
  merged: number;
  added: number;
  skipped: number;
}

function rorSuffixOf(rorId: string | null | undefined): string | null {
  if (!rorId) return null;
  return rorId.replace(/\/+$/, '').split('/').pop()?.toLowerCase() ?? null;
}

/**
 * Merge normalized OpenAlex records into the ROR/Hipo directory:
 * match by ROR id, then shared domain in the same country, then exact
 * folded name + country. Matched records gain OpenAlex aliases/domains/
 * lineage/sources; unmatched OpenAlex records are appended as their own
 * directory records (country display names are fixed up by the caller via
 * the ROR country table when available).
 */
export function mergeOpenAlexInto(
  records: Institution[],
  oaRecords: Institution[],
  retrievedAt: string,
): OpenAlexMergeStats {
  const byRor = new Map<string, Institution>();
  const byDomainCountry = new Map<string, Institution[]>();
  const byNameCountry = new Map<string, Institution>();
  const index = (record: Institution) => {
    const suffix = rorSuffixOf(record.rorId);
    if (suffix && !byRor.has(suffix)) byRor.set(suffix, record);
    for (const domain of record.domains) {
      const key = `${domain}\u0000${record.country.code}`;
      const list = byDomainCountry.get(key) ?? [];
      if (!list.includes(record)) list.push(record);
      byDomainCountry.set(key, list);
    }
    const names = [record.names.primary, ...record.names.aliases];
    for (const name of names) {
      const key = `${foldText(name)}\u0000${record.country.code}`;
      if (!byNameCountry.has(key)) byNameCountry.set(key, record);
    }
  };
  records.forEach(index);

  let merged = 0;
  let added = 0;
  let skipped = 0;
  const seenOaIds = new Set<string>();
  for (const oa of oaRecords) {
    if (seenOaIds.has(oa.id)) {
      skipped += 1;
      continue;
    }
    seenOaIds.add(oa.id);
    let target: Institution | undefined;
    const suffix = rorSuffixOf(oa.rorId);
    if (suffix) target = byRor.get(suffix);
    if (!target) {
      for (const domain of oa.domains) {
        const candidates = byDomainCountry.get(`${domain}\u0000${oa.country.code}`) ?? [];
        if (candidates.length === 1) {
          target = candidates[0];
          break;
        }
      }
    }
    if (!target) target = byNameCountry.get(`${foldText(oa.names.primary)}\u0000${oa.country.code}`);

    if (!target) {
      records.push(oa);
      index(oa);
      added += 1;
      continue;
    }
    target.domains = dedupeStrings([...target.domains, ...oa.domains], 20);
    target.names.aliases = dedupeStrings(
      [...target.names.aliases, ...oa.names.aliases, ...(foldText(oa.names.primary) !== foldText(target.names.primary) ? [oa.names.primary] : [])],
      40,
    );
    if (!target.website && oa.website) target.website = oa.website;
    target.listing.openalex = true;
    const oaSource = openAlexSourceRef({}, retrievedAt);
    if (!target.sources.some((source) => source.url === oaSource.url)) {
      target.sources = [oaSource, ...target.sources].slice(0, 120);
    }
    if (!target.lineage?.parent && oa.lineage?.parent) {
      target.lineage = oa.lineage;
    }
    merged += 1;
  }
  return { merged, added, skipped };
}

/* --------------------------------- fetch --------------------------------- */

export function buildOpenAlexUrl(type: string, cursor: string, mailto?: string): string {
  const params = new URLSearchParams({
    filter: `type:${type}`,
    'per-page': '200',
    cursor,
  });
  if (mailto) params.set('mailto', mailto);
  return `${OPENALEX_API}/institutions?${params.toString()}`;
}

interface OpenAlexPage {
  meta?: { count?: number; next_cursor?: string | null };
  results?: RawOpenAlexInstitution[];
}

async function fetchPageWithRetry(url: string, attempt = 1): Promise<OpenAlexPage> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { 'User-Agent': 'UniScope-Ingest/0.1 (openalex polite pool)', Accept: 'application/json' } });
  } catch (error) {
    if (attempt >= 3) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** (attempt - 1)));
    return fetchPageWithRetry(url, attempt + 1);
  }
  if (response.status === 429 || response.status >= 500) {
    if (attempt >= 4) throw new Error(`OpenAlex request failed: HTTP ${response.status}`);
    const wait = Math.min(30_000, Number(response.headers.get('retry-after') ?? 2) * 1000 * 2 ** (attempt - 1));
    await new Promise((resolve) => setTimeout(resolve, wait));
    return fetchPageWithRetry(url, attempt + 1);
  }
  if (!response.ok) throw new Error(`OpenAlex request failed: HTTP ${response.status} for ${url}`);
  return (await response.json()) as OpenAlexPage;
}

export interface FetchOpenAlexOptions {
  cacheDir: string;
  offline: boolean;
  refresh: boolean;
  types?: string[];
  limit?: number;
  mailto?: string;
}

export async function fetchOpenAlexInstitutions(
  options: FetchOpenAlexOptions,
): Promise<{ raw: RawOpenAlexInstitution[]; meta: OpenAlexMeta }> {
  const types = options.types && options.types.length > 0 ? options.types : [...OPENALEX_TYPES_DEFAULT];
  const mailto = options.mailto ?? process.env.OPENALEX_MAILTO ?? undefined;
  const cacheRoot = path.join(options.cacheDir, 'openalex');
  await mkdir(cacheRoot, { recursive: true });
  const retrievedAt = new Date().toISOString().slice(0, 10);
  const raw: RawOpenAlexInstitution[] = [];
  let complete = true;

  for (const type of types) {
    if (options.limit !== undefined && raw.length >= options.limit) {
      complete = false;
      break;
    }
    let cursor = '*';
    let pageNo = 0;
    for (;;) {
      pageNo += 1;
      const cacheFile = path.join(cacheRoot, `${type}-page-${String(pageNo).padStart(4, '0')}.json`);
      let page: OpenAlexPage | null = null;
      if (!options.refresh) {
        try {
          page = JSON.parse(await readFile(cacheFile, 'utf8')) as OpenAlexPage;
        } catch {
          page = null;
        }
      }
      if (!page) {
        if (options.offline) {
          complete = false;
          break;
        }
        page = await fetchPageWithRetry(buildOpenAlexUrl(type, cursor, mailto));
        await writeFile(cacheFile, JSON.stringify(page));
      }
      const results = page.results ?? [];
      for (const item of results) {
        if (options.limit !== undefined && raw.length >= options.limit) break;
        raw.push(item);
      }
      const next = page.meta?.next_cursor;
      if (!next || results.length === 0 || (options.limit !== undefined && raw.length >= options.limit)) {
        if (options.limit !== undefined && raw.length >= options.limit) complete = false;
        break;
      }
      cursor = next;
    }
  }

  const meta: OpenAlexMeta = { retrievedAt, types, count: raw.length, complete };
  if (!options.offline) {
    await writeFile(path.join(cacheRoot, 'meta.json'), JSON.stringify(meta, null, 2));
  }
  return { raw, meta };
}

/** List cached OpenAlex raw pages (used by --offline runs and tests). */
export async function readCachedOpenAlexPages(cacheDir: string): Promise<RawOpenAlexInstitution[]> {
  const root = path.join(cacheDir, 'openalex');
  let files: string[] = [];
  try {
    files = (await readdir(root)).filter((file) => file.endsWith('.json') && file !== 'meta.json').sort();
  } catch {
    return [];
  }
  const raw: RawOpenAlexInstitution[] = [];
  for (const file of files) {
    try {
      const page = JSON.parse(await readFile(path.join(root, file), 'utf8')) as OpenAlexPage;
      raw.push(...(page.results ?? []));
    } catch {
      // skip a corrupt cache page rather than failing the whole ingest
    }
  }
  return raw;
}
