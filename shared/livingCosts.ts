import type {
  CostRange,
  Institution,
  LivingCostProfile,
  LivingCostSummary,
  Region,
} from './types.js';
import type { ConvertibleRange } from './fx.js';
import { convertRange } from './fx.js';
import { foldText } from './text.js';

/**
 * UniScope living-cost model v1 — deterministic, published, and deliberately
 * coarse. It exists because directory records (ROR/Hipo/OpenAlex) carry no
 * housing, food or environment costs at all, and a search/compare product
 * that shows tuition but is silent on living costs misleads by omission.
 *
 * Honesty rules for this layer:
 *  - Every modeled figure is a RANGE, labeled "Modeled estimate".
 *  - The model uses country bands (monthly USD for a single student),
 *    a city-tier multiplier for well-known metros, and region fallbacks.
 *    It does NOT know this institution's actual dorm price.
 *  - `basis` distinguishes modeled estimates from source-checked figures
 *    read on official pages. UI badges must show the basis wherever a
 *    modeled number appears.
 *  - Missing components stay null; totals over incomplete components are
 *    reported as partial, never silently completed with a zero.
 */

export const LIVING_COST_MODEL_VERSION = 'uniscope-living-cost-model-v1';

export const LIVING_COST_METHODOLOGY: Record<string, string> = {
  [LIVING_COST_MODEL_VERSION]:
    'Modeled estimate (UniScope living-cost model v1, 2026-12-25): monthly USD bands for a single student ' +
    'by country (dormitory, rental share, meal plan, groceries, utilities, transit), adjusted by a city-tier ' +
    'multiplier for major metros and converted to the local currency at the bundled indicative FX table. ' +
    'Ranges are wide on purpose. This is not a quote from the institution — check its housing and fees pages.',
  'official-page-read':
    'Source-checked: figures read on an official institution page on the date shown in the source link.',
  reported:
    'Reported figure supplied by an institution or authority dataset; not read page-by-page by UniScope editors.',
};

export function methodologyText(methodology: string): string {
  return (
    LIVING_COST_METHODOLOGY[methodology] ??
    'Living-cost figures with their own stated basis and source; see the profile source link.'
  );
}

/* ------------------------------- model data ------------------------------ */

interface CountryBase {
  /** [dorm, rental, mealPlan, groceries, utilities, transport] monthly USD. */
  monthlyUsd: [number, number, number, number, number, number];
  currency: string;
  colIndex: number;
}

const REGION_BASES: Record<Region, CountryBase> = {
  Europe: { monthlyUsd: [650, 850, 400, 350, 165, 75], currency: 'EUR', colIndex: 118 },
  Americas: { monthlyUsd: [800, 1000, 500, 400, 175, 95], currency: 'USD', colIndex: 130 },
  Asia: { monthlyUsd: [400, 550, 250, 250, 120, 50], currency: 'USD', colIndex: 92 },
  Africa: { monthlyUsd: [320, 450, 195, 210, 105, 38], currency: 'USD', colIndex: 78 },
  Oceania: { monthlyUsd: [950, 1150, 580, 470, 190, 120], currency: 'AUD', colIndex: 142 },
  Other: { monthlyUsd: [450, 600, 280, 270, 135, 55], currency: 'USD', colIndex: 100 },
};

/** Country bands: monthly USD for one student. Indicative, compiled 2026-12. */
const COUNTRY_BASES: Record<string, CountryBase> = {
  US: { monthlyUsd: [1300, 1100, 650, 450, 180, 110], currency: 'USD', colIndex: 145 },
  CA: { monthlyUsd: [900, 1100, 550, 420, 180, 100], currency: 'CAD', colIndex: 135 },
  MX: { monthlyUsd: [420, 580, 260, 250, 120, 45], currency: 'MXN', colIndex: 92 },
  BR: { monthlyUsd: [450, 620, 280, 270, 130, 50], currency: 'BRL', colIndex: 95 },
  AR: { monthlyUsd: [380, 520, 230, 240, 115, 40], currency: 'ARS', colIndex: 88 },
  CL: { monthlyUsd: [480, 650, 300, 280, 130, 55], currency: 'CLP', colIndex: 100 },
  CO: { monthlyUsd: [380, 520, 230, 240, 115, 40], currency: 'COP', colIndex: 88 },
  PE: { monthlyUsd: [350, 480, 210, 220, 110, 38], currency: 'USD', colIndex: 82 },
  UY: { monthlyUsd: [420, 560, 260, 250, 120, 45], currency: 'USD', colIndex: 92 },
  GB: { monthlyUsd: [950, 1050, 550, 400, 190, 140], currency: 'GBP', colIndex: 135 },
  IE: { monthlyUsd: [900, 1200, 550, 450, 200, 110], currency: 'EUR', colIndex: 145 },
  CH: { monthlyUsd: [1200, 1500, 700, 600, 220, 110], currency: 'CHF', colIndex: 175 },
  NO: { monthlyUsd: [1100, 1300, 650, 550, 200, 100], currency: 'NOK', colIndex: 160 },
  DK: { monthlyUsd: [1000, 1200, 600, 500, 180, 90], currency: 'DKK', colIndex: 155 },
  SE: { monthlyUsd: [900, 1050, 550, 450, 170, 95], currency: 'SEK', colIndex: 140 },
  FI: { monthlyUsd: [700, 850, 420, 380, 160, 80], currency: 'EUR', colIndex: 125 },
  IS: { monthlyUsd: [950, 1200, 600, 520, 210, 85], currency: 'USD', colIndex: 150 },
  LU: { monthlyUsd: [950, 1250, 550, 450, 200, 60], currency: 'EUR', colIndex: 155 },
  NL: { monthlyUsd: [850, 1100, 550, 420, 190, 90], currency: 'EUR', colIndex: 140 },
  DE: { monthlyUsd: [650, 850, 400, 350, 170, 80], currency: 'EUR', colIndex: 120 },
  FR: { monthlyUsd: [700, 950, 450, 380, 160, 85], currency: 'EUR', colIndex: 125 },
  AT: { monthlyUsd: [700, 900, 420, 370, 170, 75], currency: 'EUR', colIndex: 125 },
  BE: { monthlyUsd: [750, 950, 450, 380, 180, 80], currency: 'EUR', colIndex: 130 },
  ES: { monthlyUsd: [600, 800, 380, 330, 150, 60], currency: 'EUR', colIndex: 110 },
  IT: { monthlyUsd: [650, 850, 400, 340, 160, 65], currency: 'EUR', colIndex: 115 },
  PT: { monthlyUsd: [550, 750, 350, 300, 140, 55], currency: 'EUR', colIndex: 105 },
  MT: { monthlyUsd: [650, 850, 400, 350, 160, 60], currency: 'EUR', colIndex: 118 },
  CY: { monthlyUsd: [600, 800, 370, 330, 155, 55], currency: 'EUR', colIndex: 112 },
  GR: { monthlyUsd: [500, 650, 320, 290, 150, 50], currency: 'EUR', colIndex: 100 },
  HR: { monthlyUsd: [500, 650, 300, 280, 140, 50], currency: 'EUR', colIndex: 100 },
  SI: { monthlyUsd: [550, 720, 330, 300, 150, 50], currency: 'EUR', colIndex: 105 },
  EE: { monthlyUsd: [550, 700, 330, 300, 150, 50], currency: 'EUR', colIndex: 105 },
  LV: { monthlyUsd: [480, 620, 290, 270, 140, 45], currency: 'EUR', colIndex: 98 },
  LT: { monthlyUsd: [470, 610, 285, 265, 140, 45], currency: 'EUR', colIndex: 98 },
  PL: { monthlyUsd: [450, 600, 280, 260, 140, 45], currency: 'PLN', colIndex: 95 },
  CZ: { monthlyUsd: [500, 650, 300, 280, 150, 45], currency: 'USD', colIndex: 100 },
  SK: { monthlyUsd: [500, 650, 300, 280, 145, 48], currency: 'EUR', colIndex: 100 },
  HU: { monthlyUsd: [420, 550, 260, 240, 130, 40], currency: 'USD', colIndex: 90 },
  RO: { monthlyUsd: [420, 550, 260, 250, 140, 40], currency: 'USD', colIndex: 90 },
  BG: { monthlyUsd: [400, 530, 250, 240, 130, 40], currency: 'USD', colIndex: 88 },
  RS: { monthlyUsd: [380, 520, 240, 230, 120, 40], currency: 'USD', colIndex: 85 },
  TR: { monthlyUsd: [400, 550, 260, 260, 130, 45], currency: 'TRY', colIndex: 90 },
  UA: { monthlyUsd: [350, 500, 220, 220, 110, 35], currency: 'USD', colIndex: 85 },
  RU: { monthlyUsd: [450, 600, 280, 260, 120, 40], currency: 'USD', colIndex: 95 },
  GE: { monthlyUsd: [380, 520, 230, 230, 120, 35], currency: 'USD', colIndex: 85 },
  AZ: { monthlyUsd: [340, 470, 200, 210, 110, 35], currency: 'USD', colIndex: 80 },
  KZ: { monthlyUsd: [350, 480, 210, 220, 110, 35], currency: 'USD', colIndex: 82 },
  UZ: { monthlyUsd: [280, 400, 170, 190, 95, 28], currency: 'USD', colIndex: 75 },
  IL: { monthlyUsd: [900, 1100, 500, 450, 180, 80], currency: 'ILS', colIndex: 140 },
  SA: { monthlyUsd: [600, 850, 350, 330, 180, 70], currency: 'SAR', colIndex: 115 },
  AE: { monthlyUsd: [800, 1200, 450, 400, 220, 80], currency: 'AED', colIndex: 135 },
  QA: { monthlyUsd: [750, 1100, 420, 380, 250, 60], currency: 'USD', colIndex: 130 },
  JO: { monthlyUsd: [320, 450, 190, 200, 100, 35], currency: 'USD', colIndex: 78 },
  EG: { monthlyUsd: [280, 400, 170, 190, 95, 30], currency: 'EGP', colIndex: 72 },
  MA: { monthlyUsd: [320, 450, 190, 205, 100, 35], currency: 'USD', colIndex: 78 },
  TN: { monthlyUsd: [300, 420, 180, 195, 95, 32], currency: 'USD', colIndex: 75 },
  DZ: { monthlyUsd: [260, 370, 160, 180, 90, 28], currency: 'USD', colIndex: 70 },
  NG: { monthlyUsd: [350, 500, 210, 230, 115, 40], currency: 'NGN', colIndex: 82 },
  KE: { monthlyUsd: [330, 470, 200, 210, 105, 35], currency: 'KES', colIndex: 78 },
  ZA: { monthlyUsd: [420, 580, 260, 270, 130, 50], currency: 'ZAR', colIndex: 92 },
  GH: { monthlyUsd: [320, 450, 190, 205, 100, 35], currency: 'USD', colIndex: 78 },
  ET: { monthlyUsd: [240, 340, 150, 165, 80, 25], currency: 'USD', colIndex: 62 },
  JP: { monthlyUsd: [650, 800, 350, 300, 140, 80], currency: 'JPY', colIndex: 120 },
  KR: { monthlyUsd: [550, 700, 320, 300, 130, 75], currency: 'KRW', colIndex: 115 },
  CN: { monthlyUsd: [450, 600, 250, 240, 110, 50], currency: 'CNY', colIndex: 95 },
  TW: { monthlyUsd: [500, 650, 280, 260, 120, 55], currency: 'USD', colIndex: 100 },
  HK: { monthlyUsd: [850, 1300, 450, 400, 190, 95], currency: 'HKD', colIndex: 145 },
  SG: { monthlyUsd: [1000, 1400, 500, 420, 190, 90], currency: 'SGD', colIndex: 150 },
  MY: { monthlyUsd: [380, 500, 220, 220, 110, 45], currency: 'MYR', colIndex: 85 },
  TH: { monthlyUsd: [350, 480, 200, 210, 110, 40], currency: 'THB', colIndex: 80 },
  VN: { monthlyUsd: [300, 420, 180, 190, 95, 30], currency: 'VND', colIndex: 75 },
  ID: { monthlyUsd: [320, 450, 190, 200, 100, 35], currency: 'IDR', colIndex: 78 },
  PH: { monthlyUsd: [340, 470, 200, 210, 110, 40], currency: 'PHP', colIndex: 80 },
  IN: { monthlyUsd: [300, 420, 180, 200, 90, 30], currency: 'INR', colIndex: 72 },
  PK: { monthlyUsd: [250, 350, 150, 170, 85, 25], currency: 'PKR', colIndex: 65 },
  BD: { monthlyUsd: [220, 320, 140, 160, 75, 22], currency: 'BDT', colIndex: 60 },
  LK: { monthlyUsd: [260, 360, 160, 180, 90, 28], currency: 'USD', colIndex: 68 },
  NP: { monthlyUsd: [220, 310, 140, 160, 75, 20], currency: 'USD', colIndex: 60 },
  AU: { monthlyUsd: [1100, 1300, 650, 500, 200, 130], currency: 'AUD', colIndex: 150 },
  NZ: { monthlyUsd: [900, 1050, 550, 430, 180, 110], currency: 'NZD', colIndex: 135 },
};

/** Folded city name -> cost multiplier vs the country band. */
const CITY_MULTIPLIERS: Record<string, number> = {
  'london': 1.35, 'new york': 1.4, 'san francisco': 1.45, 'los angeles': 1.3,
  'boston': 1.3, 'seattle': 1.3, 'washington': 1.3, 'chicago': 1.2, 'austin': 1.1,
  'denver': 1.15, 'paris': 1.25, 'zurich': 1.4, 'geneva': 1.35, 'amsterdam': 1.3,
  'sydney': 1.25, 'melbourne': 1.2, 'toronto': 1.2, 'vancouver': 1.25, 'montreal': 1.05,
  'oxford': 1.15, 'cambridge': 1.15, 'edinburgh': 1.15, 'dublin': 1.25,
  'stockholm': 1.2, 'oslo': 1.3, 'copenhagen': 1.25, 'helsinki': 1.1,
  'tokyo': 1.2, 'seoul': 1.15, 'singapore': 1.3, 'hong kong': 1.35,
  'beijing': 1.2, 'shanghai': 1.25, 'mumbai': 1.15, 'delhi': 1.05, 'new delhi': 1.1,
  'dubai': 1.25, 'doha': 1.15, 'tel aviv': 1.3, 'jerusalem': 1.15, 'riyadh': 1.1,
  'istanbul': 1.15, 'ankara': 1.0, 'moscow': 1.15, 'st petersburg': 1.05,
  'auckland': 1.15, 'wellington': 1.1, 'canberra': 1.1, 'perth': 1.05,
  'mexico city': 1.1, 'sao paulo': 1.15, 'buenos aires': 1.05, 'santiago': 1.1,
  'cape town': 1.1, 'johannesburg': 1.0, 'nairobi': 1.05, 'lagos': 1.1,
  'cairo': 1.05, 'bangkok': 1.1, 'kuala lumpur': 1.05, 'jakarta': 1.1,
  'manila': 1.05, 'hanoi': 1.0, 'ho chi minh city': 1.05, 'taipei': 1.1,
  'vienna': 1.1, 'berlin': 1.1, 'munich': 1.2, 'madrid': 1.1, 'barcelona': 1.15,
  'rome': 1.15, 'milan': 1.25, 'brussels': 1.15, 'warsaw': 1.05, 'prague': 1.05,
  'budapest': 1.0, 'athens': 1.05, 'lisbon': 1.1, 'reykjavik': 1.25,
  'tashkent': 1.0, 'almaty': 1.05, 'tbilisi': 1.0, 'yerevan': 1.0, 'baku': 1.0,
};

const ROUND_UNITS: Record<string, number> = {
  JPY: 1000, KRW: 5000, VND: 50000, IDR: 10000, INR: 100, CLP: 1000, COP: 10000, ARS: 100,
};

function roundMoney(amount: number, currency: string): number {
  const unit = ROUND_UNITS[currency] ?? 10;
  return Math.max(unit, Math.round(amount / unit) * unit);
}

function academicYearFor(dateIso: string): string {
  const date = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '2026/27';
  const year = date.getUTCFullYear();
  return date.getUTCMonth() >= 8 ? `${year}/${String((year + 1) % 100).padStart(2, '0')}` : `${year - 1}/${String(year % 100).padStart(2, '0')}`;
}

export function climateNotesFor(region: Region, latitude: number | null): string[] {
  const notes: string[] = [];
  if (latitude === null || !Number.isFinite(latitude)) {
    notes.push(
      region === 'Europe' || region === 'Americas'
        ? 'Seasonal heating/cooling costs vary; the modeled utilities band is an annual average.'
        : 'Climate varies widely across the region; utilities are modeled as an annual average.',
    );
    return notes;
  }
  const abs = Math.abs(latitude);
  if (abs >= 50) {
    notes.push('Cold winters: heating is a major utilities cost from roughly November to March' + (latitude < 0 ? ' (southern-hemisphere winter runs about June to August).' : '.'));
  } else if (abs >= 35) {
    notes.push(latitude < 0
      ? 'Mild southern-hemisphere seasons: winter (about June–August) needs some heating; cooling matters in summer.'
      : 'Four-season climate: budget for winter heating and summer cooling peaks.');
  } else if (abs >= 23.5) {
    notes.push('Warm climate: air-conditioning can dominate utilities in the hottest months.');
  } else {
    notes.push('Tropical climate: cooling/ventilation costs are likely year-round; monsoon/rainy-season travel can be slower.');
  }
  if (latitude < 0) notes.push('Seasons are reversed relative to the northern hemisphere.');
  return notes;
}

export interface ModelLivingCostInput {
  countryCode: string;
  region: Region;
  city: string | null;
  latitude: number | null;
  /** ISO date (YYYY-MM-DD). Defaults to the dataset build date supplied by callers. */
  modeledAt?: string;
}

/** Build a modeled living-cost profile. Deterministic; safe for any record. */
export function modelLivingCosts(input: ModelLivingCostInput): LivingCostProfile {
  const modeledAt = input.modeledAt && /^\d{4}-\d{2}-\d{2}$/.test(input.modeledAt) ? input.modeledAt : '2026-12-25';
  const code = input.countryCode.toUpperCase();
  const base = COUNTRY_BASES[code] ?? REGION_BASES[input.region] ?? REGION_BASES.Other;
  const cityKey = input.city ? foldText(input.city) : '';
  const multiplier = CITY_MULTIPLIERS[cityKey] ?? 1;
  // Convert a USD band value into the band currency, then apply the city tier.
  const fx = (usd: number) => usd * (convertRange({ min: 1, max: 1, currency: 'USD' }, base.currency)?.min ?? 1);
  const range = (usd: number, minFactor: number, maxFactor: number): CostRange => ({
    min: roundMoney(fx(usd * multiplier * minFactor), base.currency),
    max: roundMoney(fx(usd * multiplier * maxFactor), base.currency),
    currency: base.currency,
  });
  const [dorm, rental, meal, groceries, utilities, transport] = base.monthlyUsd;
  const countrySpecific = Boolean(COUNTRY_BASES[code]);
  return {
    currency: base.currency,
    basis: 'modeled-estimate',
    methodology: LIVING_COST_MODEL_VERSION,
    modeledAt,
    academicYear: academicYearFor(modeledAt),
    housing: {
      dormMonthly: range(dorm, 0.8, 1.25),
      rentalMonthly: range(rental, 0.75, 1.35),
      notes: countrySpecific
        ? 'Dormitory = on-campus room (often + meal plan); rental = shared off-campus room. Modeled, not quoted by the institution.'
        : 'Regional model — no country-specific band for this country in model v1, so the range is intentionally wide.',
    },
    food: {
      mealPlanMonthly: range(meal, 0.8, 1.25),
      groceriesMonthly: range(groceries, 0.8, 1.3),
      notes: 'Meal plan = campus dining contract; groceries = self-catering plus casual eating out. Modeled, not quoted.',
    },
    environment: {
      utilitiesMonthly: range(utilities, 0.7, 1.45),
      transportMonthly: range(transport, 0.7, 1.4),
      costOfLivingIndex: Math.round(base.colIndex * multiplier),
      climateNotes: climateNotesFor(input.region, input.latitude),
      notes: 'Utilities cover heating/cooling, electricity, water and internet share. Transport assumes a local student pass where one exists.',
    },
    source: null,
  };
}

/* --------------------------------- totals -------------------------------- */

export type HousingChoice = 'dorm' | 'rental';
export type FoodChoice = 'mealPlan' | 'groceries';

export interface LivingTotalOptions {
  /** Academic-year months used for housing/food annualisation (utilities/transport use 12). */
  months?: number;
  housing?: HousingChoice;
  food?: FoodChoice;
}

function sumRanges(ranges: Array<CostRange | null>): CostRange | null {
  if (ranges.some((range) => !range)) return null;
  const present = ranges.filter((range): range is CostRange => Boolean(range));
  const currency = present[0]!.currency;
  if (present.some((range) => range.currency !== currency)) return null;
  return {
    min: present.reduce((sum, range) => sum + range.min, 0),
    max: present.reduce((sum, range) => sum + range.max, 0),
    currency,
  };
}

export function monthlyLivingRange(
  profile: LivingCostProfile | null | undefined,
  options: Pick<LivingTotalOptions, 'housing' | 'food'> = {},
): CostRange | null {
  if (!profile) return null;
  const housing = options.housing === 'rental' ? profile.housing.rentalMonthly : (profile.housing.dormMonthly ?? profile.housing.rentalMonthly);
  const food = options.food === 'groceries' ? profile.food.groceriesMonthly : (profile.food.mealPlanMonthly ?? profile.food.groceriesMonthly);
  return sumRanges([housing, food, profile.environment.utilitiesMonthly, profile.environment.transportMonthly]);
}

export function annualLivingRange(
  profile: LivingCostProfile | null | undefined,
  options: LivingTotalOptions = {},
): CostRange | null {
  if (!profile) return null;
  const months = Math.min(12, Math.max(1, Math.round(options.months ?? 9)));
  const housing = options.housing === 'rental' ? profile.housing.rentalMonthly : (profile.housing.dormMonthly ?? profile.housing.rentalMonthly);
  const food = options.food === 'groceries' ? profile.food.groceriesMonthly : (profile.food.mealPlanMonthly ?? profile.food.groceriesMonthly);
  const scaled = (range: CostRange | null, factor: number): CostRange | null =>
    range ? { min: range.min * factor, max: range.max * factor, currency: range.currency } : null;
  return sumRanges([
    scaled(housing, months),
    scaled(food, months),
    scaled(profile.environment.utilitiesMonthly, 12),
    scaled(profile.environment.transportMonthly, 12),
  ]);
}

export interface AnnualCostEstimate {
  total: CostRange | null;
  tuition: CostRange | null;
  living: CostRange | null;
  /** True when tuition is a known annual figure included in the total. */
  includesTuition: boolean;
  missing: string[];
}

/**
 * Estimated annual cost = known annual tuition (when a per-year fact exists)
 * + modeled/reported living costs. Tuition is only included when the caller
 * supplies an annual range; otherwise the total is living-costs-only and
 * `includesTuition` is false so the UI can say so.
 */
export function estimateAnnualTotal(input: {
  tuitionAnnual: CostRange | null;
  living: LivingCostProfile | null | undefined;
  options?: LivingTotalOptions;
}): AnnualCostEstimate {
  const living = annualLivingRange(input.living, input.options ?? {});
  const missing: string[] = [];
  if (!input.tuitionAnnual) missing.push('tuition');
  if (!living) missing.push('living costs');
  let total: CostRange | null = null;
  if (living && input.tuitionAnnual) {
    const tuitionInLiving = convertRange(input.tuitionAnnual, living.currency);
    if (tuitionInLiving) {
      total = { min: tuitionInLiving.min + living.min, max: tuitionInLiving.max + living.max, currency: living.currency };
    } else {
      missing.push('currency conversion for tuition');
    }
  } else if (living) {
    total = living;
  }
  return { total, tuition: input.tuitionAnnual, living, includesTuition: Boolean(input.tuitionAnnual && total && living), missing };
}

/** Modeled annual living range expressed in USD, for filtering/sorting. */
export function livingAnnualUsd(
  profile: LivingCostProfile | null | undefined,
  options: LivingTotalOptions = {},
): CostRange | null {
  const annual = annualLivingRange(profile, options);
  if (!annual) return null;
  return convertRange(annual, 'USD');
}

export function toLivingCostSummary(profile: LivingCostProfile | null | undefined): LivingCostSummary | null {
  if (!profile) return null;
  return {
    currency: profile.currency,
    basis: profile.basis,
    methodology: profile.methodology,
    modeledAt: profile.modeledAt,
    housingMonthly: profile.housing.dormMonthly ?? profile.housing.rentalMonthly,
    foodMonthly: profile.food.mealPlanMonthly ?? profile.food.groceriesMonthly,
    environmentMonthly: sumRanges([profile.environment.utilitiesMonthly, profile.environment.transportMonthly]),
    costOfLivingIndex: profile.environment.costOfLivingIndex,
  };
}

/**
 * Resolve the living-cost profile to show for a record: the stored profile
 * when present, otherwise a modeled profile derived from country/city so
 * older builds and saved snapshots still show cost context (labeled modeled).
 */
export function resolveLivingCosts(
  record: Pick<Institution, 'livingCosts' | 'country' | 'region' | 'locations'>,
): LivingCostProfile {
  if (record.livingCosts) return record.livingCosts;
  const primary = record.locations.find((location) => location.city) ?? record.locations[0];
  return modelLivingCosts({
    countryCode: record.country.code,
    region: record.region,
    city: primary?.city ?? null,
    latitude: primary?.latitude ?? null,
  });
}

export function isLivingCostProfile(value: unknown): value is LivingCostProfile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Partial<LivingCostProfile>;
  return Boolean(
    profile.currency &&
      (profile.basis === 'modeled-estimate' || profile.basis === 'source-checked' || profile.basis === 'reported') &&
      profile.housing &&
      profile.food &&
      profile.environment,
  );
}

export type { ConvertibleRange };
