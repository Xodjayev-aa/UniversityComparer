import type {
  CostBasis,
  CostRange,
  Institution,
  LivingCostProfile,
} from '../../shared/types';
import { convertRange, FX_META } from '../../shared/fx';
import {
  annualLivingRange,
  estimateAnnualTotal,
  monthlyLivingRange,
  resolveLivingCosts,
  type AnnualCostEstimate,
  type LivingTotalOptions,
} from '../../shared/livingCosts';
import { formatMoney } from './format';
import type { CostPreferences } from './preferences';

export { resolveLivingCosts };
export { FX_META };

export function costBasisInfo(basis: CostBasis): { label: string; tone: 'positive' | 'caution' | 'muted'; description: string } {
  switch (basis) {
    case 'source-checked':
      return {
        label: 'Source-checked cost',
        tone: 'positive',
        description: 'Read on an official institution page on the date shown. Check the linked page before relying on it.',
      };
    case 'reported':
      return {
        label: 'Reported cost',
        tone: 'caution',
        description: 'Reported by an institution or authority dataset; not read page-by-page by UniScope editors.',
      };
    default:
      return {
        label: 'Modeled estimate',
        tone: 'muted',
        description:
          'Estimate from UniScope’s published living-cost model (country band + city tier), not a price quoted by the institution. Ranges are intentionally wide.',
      };
  }
}

export interface DisplayRange {
  text: string;
  /** True when converted from the profile currency with indicative FX. */
  converted: boolean;
  /** Currency actually displayed. */
  currency: string;
  range: CostRange;
}

/**
 * Format a cost range in the preferred display currency/period context.
 * Conversion uses the bundled static FX table and is flagged so the UI can
 * show the disclaimer. Unconvertible currencies fall back to local amounts.
 */
export function displayRange(range: CostRange | null, prefs: CostPreferences): DisplayRange | null {
  if (!range) return null;
  const target = prefs.currency === 'local' ? range.currency : prefs.currency;
  if (target === range.currency) {
    return { text: formatRangeLocal(range), converted: false, currency: range.currency, range };
  }
  const converted = convertRange(range, target);
  if (!converted) {
    return { text: formatRangeLocal(range), converted: false, currency: range.currency, range };
  }
  return { text: formatRangeLocal(converted), converted: true, currency: target, range: converted };
}

export function formatRangeLocal(range: CostRange): string {
  if (range.min === range.max) return formatMoney(range.min, range.currency);
  return `${formatMoney(range.min, range.currency)}–${formatMoney(range.max, range.currency).replace(`${range.currency} `, '')}`;
}

export function livingOptions(prefs: CostPreferences): LivingTotalOptions {
  return { months: prefs.months, housing: prefs.housing, food: prefs.food };
}

export function monthlyLivingForDisplay(profile: LivingCostProfile, prefs: CostPreferences): DisplayRange | null {
  return displayRange(monthlyLivingRange(profile, livingOptions(prefs)), prefs);
}

export function annualLivingForDisplay(profile: LivingCostProfile, prefs: CostPreferences): DisplayRange | null {
  return displayRange(annualLivingRange(profile, livingOptions(prefs)), prefs);
}

/**
 * Annual tuition range from an institution's per-year fee facts (client
 * mirror of the server summary). Prefers institution-wide facts; falls back
 * to programme facts. Returns null when no per-year fact exists.
 */
export function annualTuitionRange(record: Institution): CostRange | null {
  const facts = [
    ...(record.tuition ?? []),
    ...(record.programs ?? []).flatMap((program) => program.tuition ?? []),
  ].filter((fee) => fee.unit === 'per-year' && fee.amount && typeof fee.amount.min === 'number');
  if (facts.length === 0) return null;
  const sorted = [...facts].sort((a, b) => a.amount.min - b.amount.min);
  const cheapest = sorted[0]!;
  const sameCurrency = facts.filter((fee) => fee.amount.currency === cheapest.amount.currency);
  return {
    min: Math.min(...sameCurrency.map((fee) => fee.amount.min)),
    max: Math.max(...sameCurrency.map((fee) => fee.amount.max ?? fee.amount.min)),
    currency: cheapest.amount.currency,
  };
}

export interface RecordCostEstimate extends AnnualCostEstimate {
  profile: LivingCostProfile;
  /** Display-converted annual total, when a total exists. */
  totalDisplay: DisplayRange | null;
  livingDisplay: DisplayRange | null;
}

export function estimateForRecord(
  record: Institution,
  prefs: CostPreferences,
  tuitionOverride?: CostRange | null,
): RecordCostEstimate {
  const profile = resolveLivingCosts(record);
  const tuition = tuitionOverride !== undefined ? tuitionOverride : annualTuitionRange(record);
  const estimate = estimateAnnualTotal({ tuitionAnnual: tuition, living: profile, options: livingOptions(prefs) });
  return {
    ...estimate,
    profile,
    totalDisplay: estimate.total ? displayRange(estimate.total, prefs) : null,
    livingDisplay: estimate.living ? displayRange(estimate.living, prefs) : null,
  };
}

export function fxDisclaimer(): string {
  return FX_META.note;
}
