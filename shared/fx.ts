/**
 * Static, indicative exchange-rate table.
 *
 * UniScope does NOT fetch live FX rates. These rates are bundled with the
 * release so modeled living-cost estimates can be displayed in a small set
 * of display currencies. Source-checked tuition facts keep their original
 * currency for ranking; conversion is only applied to modeled estimates
 * and to totals the user explicitly asks to see converted, and every such
 * figure carries the disclaimer in FX_META.
 *
 * Rates are "units of currency per 1 USD", compiled 2026-12-01. They are
 * rounded, indicative, and will drift from market rates. Verify before
 * making financial, visa or enrolment decisions.
 */

export interface FxMeta {
  /** ISO date the table was compiled. */
  date: string;
  base: string;
  note: string;
}

export const FX_META: FxMeta = {
  date: '2026-12-01',
  base: 'USD',
  note:
    'Indicative rates compiled 2026-12-01 and bundled with this release — not live market rates. ' +
    'Converted figures are for rough comparison only; check a current rate before budgeting, paying fees or applying for a visa.',
};

/** Units per 1 USD. */
export const FX_RATES_PER_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CHF: 0.88,
  CAD: 1.36,
  AUD: 1.52,
  NZD: 1.68,
  JPY: 155,
  KRW: 1350,
  CNY: 7.2,
  HKD: 7.82,
  SGD: 1.34,
  INR: 83.5,
  BRL: 5.1,
  ZAR: 18.2,
  TRY: 34.5,
  SEK: 10.4,
  NOK: 10.8,
  DKK: 6.85,
  PLN: 3.95,
  AED: 3.67,
  SAR: 3.75,
  ILS: 3.7,
  THB: 36,
  IDR: 15600,
  MYR: 4.7,
  PHP: 56,
  VND: 24500,
  PKR: 278,
  BDT: 110,
  EGP: 48,
  NGN: 1550,
  KES: 129,
  MXN: 17.1,
  ARS: 980,
  CLP: 950,
  COP: 4100,
};

export const FX_CURRENCIES = Object.keys(FX_RATES_PER_USD).filter((code) => FX_RATES_PER_USD[code]! > 0);

export function fxRate(from: string, to: string): number | null {
  const fromRate = FX_RATES_PER_USD[from.toUpperCase()];
  const toRate = FX_RATES_PER_USD[to.toUpperCase()];
  if (!fromRate || !toRate) return null;
  return toRate / fromRate;
}

/** Convert a single amount; returns null when either currency is unmapped. */
export function convertAmount(amount: number, from: string, to: string): number | null {
  if (!Number.isFinite(amount)) return null;
  if (from.toUpperCase() === to.toUpperCase()) return amount;
  const rate = fxRate(from, to);
  if (rate === null) return null;
  return Math.round(amount * rate);
}

export interface ConvertibleRange {
  min: number;
  max: number;
  currency: string;
}

/** Convert a range; returns null when either currency is unmapped. */
export function convertRange<T extends ConvertibleRange>(range: T, to: string): (T & { currency: string }) | null {
  if (range.currency.toUpperCase() === to.toUpperCase()) return { ...range, currency: to.toUpperCase() };
  const min = convertAmount(range.min, range.currency, to);
  const max = convertAmount(range.max, range.currency, to);
  if (min === null || max === null) return null;
  return { ...range, min, max, currency: to.toUpperCase() };
}
