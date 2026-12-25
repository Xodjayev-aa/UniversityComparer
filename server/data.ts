import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import type {
  CostRange,
  CoverageStats,
  Institution,
  InstitutionKind,
  InstitutionLineage,
  InstitutionSummary,
  InstitutionVerification,
  LivingCostProfile,
  Region,
  SourceInfo,
} from '../shared/types.js';
import { foldText, compactText } from '../shared/text.js';
import { buildCoverage } from '../scripts/lib/coverage.js';
import { institutionDatasetSchema, institutionSchema } from '../shared/schema.js';
import {
  livingAnnualUsd,
  resolveLivingCosts,
  toLivingCostSummary,
} from '../shared/livingCosts.js';
import { deriveNameLineage, systemKeyFor } from '../shared/lineage.js';

export class DataUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DataUnavailableError';
  }
}

export interface DatasetMeta {
  schemaVersion: 1;
  generatedAt: string;
  directoryAsOf: string;
  sources: SourceInfo[];
  institutions: Institution[];
}

export interface SearchableName {
  value: string;
  folded: string;
  compact: string;
  kind: 'primary' | 'alternate' | 'local' | 'former' | 'official';
}

export interface SearchEntry {
  id: string;
  record: Institution;
  names: SearchableName[];
  primaryFolded: string;
  primaryCompact: string;
  cities: string[];
  cityFolded: string[];
  countryFolded: string;
  countryCode: string;
  region: string;
  programCount: number;
  degrees: Set<string>;
  languages: Set<string>;
  subjects: Set<string>;
  studyModes: Set<string>;
  feeFactCount: number;
  deadlineCount: number;
  recognitionCount: number;
  hasFeeFacts: boolean;
  verified: boolean;
  sortName: string;
  allFolded: string;
  /** Compact (space-free) concatenation of all searchable names, for fast rejection. */
  allCompact: string;
  allTokens: Set<string>;
  kind: InstitutionKind;
  tags: Set<string>;
  /** Resolved living-cost profile (stored, or modeled from country/city). */
  livingCosts: LivingCostProfile;
  /** Midpoint of the modeled annual living range in USD; null if unconvertible. */
  livingAnnualUsdMid: number | null;
  tuitionAnnualRange: CostRange | null;
}

const REGIONS_SET = new Set<string>(['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Other']);
const KINDS_SET = new Set<string>([
  'university',
  'technical-university',
  'college',
  'institute',
  'academy',
  'not-classified',
]);

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function asObjectArray(value: unknown): Array<Record<string, unknown>> {
  return asArray<unknown>(value).filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
  );
}

function asStringArray(value: unknown): string[] {
  return asArray<unknown>(value).filter((item): item is string => typeof item === 'string');
}

/** Derived filter tags for a record. Exported for facets and tests. */
export function tagsForRecord(record: Institution): Set<string> {
  const tags = new Set<string>();
  if (record.verification?.level === 'source-checked') tags.add('source-checked');
  const hasFees =
    asObjectArray(record.tuition).length > 0 ||
    asObjectArray(record.programs).some((program) => asObjectArray(program.tuition).length > 0);
  if (hasFees) tags.add('has-fees');
  if (asObjectArray(record.recognition).length > 0) tags.add('has-recognition');
  if (asObjectArray(record.campuses).length > 0) tags.add('has-campuses');
  if (record.website) tags.add('has-website');
  if (record.kind && record.kind !== 'not-classified') tags.add(`kind-${record.kind}`);
  const lineage = deriveNameLineage(record);
  if (lineage?.systemName) tags.add('in-system');
  if (lineage?.classification === 'campus') tags.add('campus');
  if (asObjectArray(record.locations).some((location) => location.city)) tags.add('has-city');
  return tags;
}

/**
 * Annual tuition range from per-year fee facts (any applicant category, first
 * currency wins by lowest minimum). Null when no per-year fact exists — the
 * UI then shows living-cost-only totals and says tuition is not included.
 */
export function tuitionAnnualRangeFor(record: Institution): CostRange | null {
  const facts = [
    ...asObjectArray(record.tuition),
    ...asObjectArray(record.programs).flatMap((program) => asObjectArray(program.tuition)),
  ].filter((fee) => fee.unit === 'per-year');
  let best: CostRange | null = null;
  for (const fee of facts) {
    const amount = fee.amount as { min?: unknown; max?: unknown; currency?: unknown } | undefined;
    if (!amount || typeof amount.min !== 'number' || typeof amount.currency !== 'string') continue;
    const range: CostRange = {
      min: amount.min,
      max: typeof amount.max === 'number' ? amount.max : amount.min,
      currency: amount.currency,
    };
    if (!best || range.min < best.min) best = range;
  }
  if (best) {
    for (const fee of facts) {
      const amount = fee.amount as { min?: unknown; max?: unknown; currency?: unknown } | undefined;
      if (!amount || amount.currency !== best.currency || typeof amount.min !== 'number') continue;
      if (amount.min < best.min) best.min = amount.min;
      const candidateMax = typeof amount.max === 'number' ? amount.max : amount.min;
      if (candidateMax > best.max) best.max = candidateMax;
    }
  }
  return best;
}

function namesFor(record: Institution): SearchableName[] {
  const list: SearchableName[] = [];
  const add = (value: string, kind: SearchableName['kind']) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const folded = foldText(trimmed);
    if (!folded) return;
    list.push({ value: trimmed, folded, compact: compactText(trimmed), kind });
  };
  const names = record.names ?? ({} as Institution['names']);
  if (typeof names.primary === 'string') add(names.primary, 'primary');
  if (typeof names.official === 'string' && names.official) add(names.official, 'official');
  for (const alias of asStringArray(names.aliases)) add(alias, 'alternate');
  for (const local of asObjectArray(names.localNames)) {
    if (typeof local.value === 'string') add(local.value, 'local');
  }
  for (const former of asStringArray(names.formerNames)) add(former, 'former');
  const seen = new Set<string>();
  return list.filter((name) => {
    const key = `${name.folded}|${name.kind === 'primary' ? 'primary' : 'other'}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function makeEntry(record: Institution): SearchEntry {
  const names = namesFor(record);
  const primary = names.find((name) => name.kind === 'primary') ?? names[0];
  const locations = asObjectArray(record.locations) as unknown as Institution['locations'];
  const programs = asObjectArray(record.programs) as unknown as Institution['programs'];
  const tuition = asObjectArray(record.tuition) as unknown as Institution['tuition'];
  const admissions = (record.admissions ?? {}) as Institution['admissions'];
  const cities = [
    ...new Set(
      locations
        .map((location) => location.city)
        .filter((city): city is string => Boolean(city)),
    ),
  ];
  const cityFolded = cities.map((city) => foldText(city)).filter(Boolean);
  const countryFolded = foldText(record.country?.name ?? '');
  const programCount = programs.length;
  const degrees = new Set(programs.map((program) => program.degreeLevel).filter(Boolean));
  const languages = new Set(
    programs.map((program) => program.language).filter((value): value is string => Boolean(value)),
  );
  const subjects = new Set(programs.map((program) => program.subjectArea).filter(Boolean));
  const studyModes = new Set<string>([
    ...asStringArray(record.studyModes),
    ...programs.flatMap((program) => asStringArray(program.studyModes)),
  ]);
  const feeFactCount =
    tuition.length + programs.reduce((sum, program) => sum + asObjectArray(program.tuition).length, 0);
  const deadlineCount =
    asObjectArray(admissions.deadlines).length +
    programs.reduce((sum, program) => sum + asObjectArray(program.deadlines).length, 0);
  const livingCosts = resolveLivingCosts(record);
  const annualUsd = livingAnnualUsd(livingCosts);
  const tuitionAnnualRange = tuitionAnnualRangeFor(record);
  const allFolded = [
    ...names.map((name) => name.value),
    ...cities,
    record.country.name,
    record.region,
  ]
    .map((value) => foldText(value))
    .filter(Boolean)
    .join(' ');
  const allTokens = new Set(allFolded.split(' ').filter(Boolean));
  const allCompact = names.map((name) => name.compact).filter(Boolean).join(' ');
  return {
    id: record.id,
    record,
    names,
    primaryFolded: primary?.folded ?? foldText(record.names?.primary ?? ''),
    primaryCompact: primary?.compact ?? compactText(record.names?.primary ?? ''),
    cities,
    cityFolded,
    countryFolded,
    countryCode: record.country?.code ?? '',
    region: record.region,
    programCount,
    degrees,
    languages,
    subjects,
    studyModes,
    feeFactCount,
    deadlineCount,
    recognitionCount: asObjectArray(record.recognition).length,
    hasFeeFacts: feeFactCount > 0,
    verified: record.verification?.level === 'source-checked',
    sortName: foldText(record.names?.primary ?? ''),
    allFolded,
    allCompact,
    allTokens,
    kind: KINDS_SET.has(record.kind ?? '') ? record.kind : 'not-classified',
    tags: tagsForRecord(record),
    livingCosts,
    livingAnnualUsdMid: annualUsd ? (annualUsd.min + annualUsd.max) / 2 : null,
    tuitionAnnualRange,
  };
}

export function summarize(
  record: Institution,
  matchedOn: string | null = null,
  lineage?: InstitutionLineage | null,
): InstitutionSummary {
  const locations = asObjectArray(record.locations) as unknown as Institution['locations'];
  const programs = asObjectArray(record.programs) as unknown as Institution['programs'];
  const city = locations.find((location) => location.city)?.city ?? null;
  const livingCosts = resolveLivingCosts(record);
  return {
    id: record.id,
    name: record.names?.primary ?? record.id,
    country: record.country ?? { code: '', name: '' },
    region: REGIONS_SET.has(record.region ?? '') ? record.region : 'Other',
    city,
    website: record.website ?? null,
    scope: record.scope === 'education' ? 'education' : 'university',
    listing: record.listing,
    verificationLevel: record.verification?.level === 'source-checked' ? 'source-checked' : 'directory-only',
    programs: {
      count: programs.length,
      degreeLevels: [...new Set(programs.map((program) => program.degreeLevel).filter(Boolean))],
      languages: [
        ...new Set(programs.map((program) => program.language).filter((value): value is string => Boolean(value))),
      ],
      subjects: [...new Set(programs.map((program) => program.subjectArea).filter(Boolean))],
    },
    hasFeeFacts:
      asObjectArray(record.tuition).length > 0 ||
      programs.some((program) => asObjectArray(program.tuition).length > 0),
    hasRecognition: asObjectArray(record.recognition).length > 0,
    matchedOn,
    kind: KINDS_SET.has(record.kind ?? '') ? record.kind : 'not-classified',
    tags: [...tagsForRecord(record)],
    tuitionAnnualRange: tuitionAnnualRangeFor(record),
    livingCosts: toLivingCostSummary(livingCosts),
    livingAnnualUsd: livingAnnualUsd(livingCosts),
    lineage: lineage ?? deriveNameLineage(record),
  };
}

export class DataStore {
  readonly dataset: DatasetMeta;
  readonly coverage: CoverageStats;
  readonly byId: Map<string, Institution>;
  readonly entries: SearchEntry[];
  readonly dataDir: string;
  /** Country-code buckets so filtered searches skip most entries up front. */
  readonly byCountry: Map<string, SearchEntry[]>;
  /** Scope buckets ('university' | 'education'). */
  readonly byScope: Map<string, SearchEntry[]>;
  /** System-name groups for lineage branch/sibling resolution. */
  private readonly bySystem: Map<string, Institution[]>;
  /** Registry parent ROR id -> child records. */
  private readonly childrenByParentRor: Map<string, Institution[]>;
  /** Records skipped during safe loading (malformed or duplicate). */
  skippedRecords = 0;

  constructor(dataset: DatasetMeta, coverage: CoverageStats, dataDir = '') {
    this.dataset = dataset;
    this.coverage = coverage;
    this.dataDir = dataDir;
    this.byId = new Map(dataset.institutions.map((record) => [record.id, record]));
    this.entries = dataset.institutions.map(makeEntry);
    this.byCountry = new Map();
    this.byScope = new Map();
    this.bySystem = new Map();
    this.childrenByParentRor = new Map();
    for (const entry of this.entries) {
      const push = (map: Map<string, SearchEntry[]>, key: string) => {
        const list = map.get(key) ?? [];
        list.push(entry);
        map.set(key, list);
      };
      push(this.byCountry, entry.countryCode);
      push(this.byScope, entry.record.scope === 'education' ? 'education' : 'university');
      const lineage = deriveNameLineage(entry.record);
      const systemKey = systemKeyFor(lineage);
      if (systemKey) {
        const list = this.bySystem.get(systemKey) ?? [];
        list.push(entry.record);
        this.bySystem.set(systemKey, list);
      }
      const parentRor = entry.record.lineage?.parentRorId;
      if (parentRor) {
        const list = this.childrenByParentRor.get(parentRor) ?? [];
        list.push(entry.record);
        this.childrenByParentRor.set(parentRor, list);
      }
    }
  }

  get sourceCheckedCount(): number {
    return this.coverage.totals.sourceChecked;
  }

  /**
   * Full lineage for a record: stored/registry parent when present, plus
   * dataset-wide branches (registry children, else same-system siblings).
   * Returns null when there is nothing honest to show.
   */
  lineageFor(record: Institution): InstitutionLineage | null {
    const base = deriveNameLineage(record);
    if (!base && !record.rorId) return null;
    const children = record.rorId ? (this.childrenByParentRor.get(record.rorId) ?? []) : [];
    let branches = children
      .filter((child) => child.id !== record.id)
      .map((child) => ({
        institutionId: child.id,
        name: child.names?.primary ?? child.id,
        rorId: child.rorId ?? null,
        openAlexId: null,
      }));
    if (branches.length === 0 && base) {
      const systemKey = systemKeyFor(base);
      if (systemKey) {
        branches = (this.bySystem.get(systemKey) ?? [])
          .filter((sibling) => sibling.id !== record.id)
          .slice(0, 24)
          .map((sibling) => ({
            institutionId: sibling.id,
            name: sibling.names?.primary ?? sibling.id,
            rorId: sibling.rorId ?? null,
            openAlexId: null,
          }));
      }
    }
    if (!base && branches.length === 0) return null;
    return {
      parent: base?.parent ?? record.lineage?.parent ?? null,
      parentRorId: base?.parentRorId ?? record.lineage?.parentRorId ?? null,
      systemName: base?.systemName ?? null,
      systemBasis: base?.systemBasis ?? null,
      classification: base?.classification ?? 'main',
      branches,
      affiliated: base?.affiliated ?? [],
    };
  }

  /** Detail-view record with resolved living costs and lineage attached. */
  detailRecord(record: Institution): Institution {
    return {
      ...record,
      livingCosts: resolveLivingCosts(record),
      lineage: this.lineageFor(record),
    };
  }
}

function resolveDataDir(explicit?: string): string {
  return path.resolve(explicit ?? process.env.UNISCOPE_DATA_DIR ?? path.join(process.cwd(), 'data', 'build'));
}

async function readDatasetFile(dataDir: string): Promise<{ json: string; file: string }> {
  // Remote dataset (e.g. object storage / GitHub release asset) so a large
  // build does not have to ship inside the serverless bundle. https only.
  const remote = process.env.UNISCOPE_DATASET_URL;
  if (remote) {
    let url: URL;
    try {
      url = new URL(remote);
    } catch {
      throw new DataUnavailableError('UNISCOPE_DATASET_URL is not a valid URL.');
    }
    if (url.protocol !== 'https:') {
      throw new DataUnavailableError('UNISCOPE_DATASET_URL must use https.');
    }
    const response = await fetch(url, { headers: { Accept: 'application/gzip' } });
    if (!response.ok) {
      throw new DataUnavailableError(`Remote dataset download failed (HTTP ${response.status}).`);
    }
    const compressed = Buffer.from(await response.arrayBuffer());
    const isGzip = compressed[0] === 0x1f && compressed[1] === 0x8b;
    return {
      json: isGzip ? gunzipSync(compressed).toString('utf8') : compressed.toString('utf8'),
      file: remote,
    };
  }
  const gzipPath = path.join(dataDir, 'institutions.json.gz');
  const jsonPath = path.join(dataDir, 'institutions.json');
  if (existsSync(gzipPath)) {
    const compressed = await readFile(gzipPath);
    return { json: gunzipSync(compressed).toString('utf8'), file: gzipPath };
  }
  if (existsSync(jsonPath)) {
    return { json: await readFile(jsonPath, 'utf8'), file: jsonPath };
  }
  throw new DataUnavailableError(
    `No dataset found in ${dataDir}. Run “npm run ingest” to build data/build/institutions.json.gz.`,
  );
}

/**
 * Structural sanitizer: coerce one raw record into a safe Institution or
 * reject it (null). Guarantees the array/object shapes downstream code
 * (search, summarize, compare serialization) relies on, without paying
 * full Zod validation on every cold start. Full schema validation stays
 * available via UNISCOPE_VALIDATE_DATA=1 / `npm run validate:data`.
 */
export function sanitizeInstitution(raw: unknown): Institution | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id : '';
  const names = (record.names ?? {}) as Record<string, unknown>;
  const primary = typeof names.primary === 'string' ? names.primary.trim() : '';
  if (!/^[a-z0-9][a-z0-9-]{3,90}$/.test(id) || !primary) return null;
  const country = (record.country ?? {}) as Record<string, unknown>;
  const countryCode = typeof country.code === 'string' ? country.code.toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(countryCode)) return null;

  const programs = asObjectArray(record.programs).map((program) => ({
    ...program,
    id: typeof program.id === 'string' ? program.id : 'prog-unknown',
    name: typeof program.name === 'string' ? program.name : 'Unknown programme',
    degreeLevel: program.degreeLevel,
    subjectArea: program.subjectArea,
    language: typeof program.language === 'string' ? program.language : null,
    studyModes: asStringArray(program.studyModes),
    duration: typeof program.duration === 'string' ? program.duration : null,
    campus: typeof program.campus === 'string' ? program.campus : null,
    faculty: typeof program.faculty === 'string' ? program.faculty : null,
    admissionsUrl: typeof program.admissionsUrl === 'string' ? program.admissionsUrl : null,
    source: program.source,
    verification: program.verification,
    tuition: asObjectArray(program.tuition),
    deadlines: asObjectArray(program.deadlines),
    notes: typeof program.notes === 'string' ? program.notes : null,
  }));
  const admissionsRaw = (record.admissions ?? {}) as Record<string, unknown>;
  const verificationRaw = (record.verification ?? {}) as Record<string, unknown>;
  const listingRaw = (record.listing ?? {}) as Record<string, unknown>;

  const sanitized = {
    ...record,
    id,
    rorId: typeof record.rorId === 'string' ? record.rorId : null,
    domains: asStringArray(record.domains).slice(0, 64),
    names: {
      primary,
      official: typeof names.official === 'string' ? names.official : null,
      aliases: asStringArray(names.aliases).slice(0, 64),
      localNames: asObjectArray(names.localNames).filter(
        (local) => typeof local.value === 'string' && typeof local.lang === 'string',
      ),
      formerNames: asStringArray(names.formerNames).slice(0, 32),
    },
    country: {
      code: countryCode,
      name: typeof country.name === 'string' && country.name ? country.name : countryCode,
    },
    region: REGIONS_SET.has(String(record.region)) ? record.region : 'Other',
    locations: asObjectArray(record.locations)
      .filter((location) => typeof location.countryCode === 'string')
      .slice(0, 8)
      .map((location) => ({
        city: typeof location.city === 'string' ? location.city : null,
        region: typeof location.region === 'string' ? location.region : null,
        countryCode: String(location.countryCode).toUpperCase(),
        countryName: typeof location.countryName === 'string' ? location.countryName : countryCode,
        latitude: typeof location.latitude === 'number' ? location.latitude : null,
        longitude: typeof location.longitude === 'number' ? location.longitude : null,
        role: location.role === 'additional' ? 'additional' : 'primary',
        source: location.source === 'hipo' || location.source === 'official' ? location.source : 'ror',
      })),
    website: typeof record.website === 'string' ? record.website : null,
    kind: KINDS_SET.has(String(record.kind)) ? record.kind : 'not-classified',
    scope: record.scope === 'education' ? 'education' : 'university',
    listing: {
      hipo: listingRaw.hipo === true,
      ror: listingRaw.ror === true,
      openalex: listingRaw.openalex === true ? true : undefined,
      curated: listingRaw.curated === true,
      scopeBasis: listingRaw.scopeBasis,
      basisNote: typeof listingRaw.basisNote === 'string' && listingRaw.basisNote ? listingRaw.basisNote : 'Directory record.',
    },
    established: typeof record.established === 'number' ? record.established : null,
    languages: asStringArray(record.languages).slice(0, 32),
    studyModes: asStringArray(record.studyModes).slice(0, 2),
    campuses: asObjectArray(record.campuses),
    recognition: asObjectArray(record.recognition),
    programs,
    tuition: asObjectArray(record.tuition),
    scholarships: asObjectArray(record.scholarships),
    admissions: {
      requirements: asObjectArray(admissionsRaw.requirements),
      deadlines: asObjectArray(admissionsRaw.deadlines),
      links: asObjectArray(admissionsRaw.links),
    },
    verification: {
      level: verificationRaw.level === 'source-checked' ? 'source-checked' : 'directory-only',
      lastCheckedAt: typeof verificationRaw.lastCheckedAt === 'string' ? verificationRaw.lastCheckedAt : null,
      checkedFacts: typeof verificationRaw.checkedFacts === 'number' ? verificationRaw.checkedFacts : 0,
      note: typeof verificationRaw.note === 'string' && verificationRaw.note ? verificationRaw.note : 'Directory-only record.',
    },
    sources: asObjectArray(record.sources),
    dataNotes: asStringArray(record.dataNotes).slice(0, 32),
    livingCosts: (record.livingCosts ?? null) as Institution['livingCosts'],
    lineage: (record.lineage ?? null) as Institution['lineage'],
  };
  return sanitized as unknown as Institution;
}

function nameHint(raw: unknown): string {
  if (raw && typeof raw === 'object') {
    const record = raw as { id?: unknown; names?: { primary?: unknown } };
    return String(record.id ?? record.names?.primary ?? '(no id)');
  }
  return '(not an object)';
}

export async function loadData(options: { dataDir?: string; validate?: boolean } = {}): Promise<DataStore> {
  const dataDir = resolveDataDir(options.dataDir);
  const { json, file } = await readDatasetFile(dataDir);
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new DataUnavailableError(`The dataset at ${file} is not valid JSON.`);
  }
  const candidate = parsed as Partial<DatasetMeta>;
  if (
    !candidate ||
    candidate.schemaVersion !== 1 ||
    !Array.isArray(candidate.institutions) ||
    typeof candidate.generatedAt !== 'string'
  ) {
    throw new DataUnavailableError('The dataset is missing a schemaVersion, generatedAt or institutions array.');
  }

  const strictValidate = options.validate === true;

  // Per-record safe loading: a single malformed or duplicate record is
  // skipped and logged instead of taking the whole dataset (and therefore
  // search/compare) down. Strict mode (`validate: true`, used by the
  // validate:data script) still fails loudly on the first bad record.
  const seenIds = new Set<string>();
  const institutions: Institution[] = [];
  let skipped = 0;
  for (const raw of candidate.institutions) {
    const record = sanitizeInstitution(raw);
    if (!record || seenIds.has(record.id)) {
      skipped += 1;
      if (strictValidate) {
        throw new DataUnavailableError(
          `Dataset record ${skipped} is malformed or a duplicate id (near ${nameHint(raw)}). First failure stops strict validation.`,
        );
      }
      continue;
    }
    if (strictValidate || process.env.UNISCOPE_VALIDATE_DATA === '1') {
      const checked = institutionSchema.safeParse(record);
      if (!checked.success) {
        skipped += 1;
        if (strictValidate) {
          throw new DataUnavailableError(
            `Record ${record.id} failed schema validation: ${checked.error.issues[0]?.message ?? 'unknown'}`,
          );
        }
        if (skipped <= 5) {
          console.warn(`[data] skipping invalid record ${record.id}: ${checked.error.issues[0]?.message ?? 'validation failed'}`);
        }
        continue;
      }
    }
    seenIds.add(record.id);
    institutions.push(record);
  }
  if (skipped > 0) {
    console.warn(`[data] skipped ${skipped} malformed/duplicate record(s) while loading ${file}; continuing with ${institutions.length}.`);
  }

  const dataset: DatasetMeta = {
    schemaVersion: 1,
    generatedAt: candidate.generatedAt,
    directoryAsOf: candidate.directoryAsOf ?? '',
    sources: Array.isArray(candidate.sources) ? candidate.sources : [],
    institutions,
  };
  if (dataset.institutions.length === 0) {
    throw new DataUnavailableError('The dataset contains no institutions.');
  }

  let coverage: CoverageStats;
  try {
    coverage = JSON.parse(await readFile(path.join(dataDir, 'coverage.json'), 'utf8')) as CoverageStats;
    if (!coverage?.totals || !Array.isArray(coverage.countries)) throw new Error('bad coverage');
  } catch {
    coverage = buildCoverage({
      records: dataset.institutions,
      sources: dataset.sources,
      generatedAt: dataset.generatedAt,
      directoryAsOf: dataset.directoryAsOf,
      history: [],
    });
  }

  return new DataStore(dataset, coverage, dataDir);
}

export function verificationLabel(level: InstitutionVerification['level']): string {
  return level === 'source-checked' ? 'Source-checked' : 'Directory record';
}
