import { describe, expect, it } from 'vitest';
import { convertAmount, convertRange } from '../../shared/fx';
import {
  annualLivingRange,
  estimateAnnualTotal,
  monthlyLivingRange,
} from '../../shared/livingCosts';
import type { LivingCostProfile } from '../../shared/types';
import { diffCheckpoints, type Checkpoint } from '../../src/lib/checkpoints';

const profile: LivingCostProfile = {
  currency: 'USD',
  basis: 'modeled-estimate',
  methodology: 'uniscope-living-cost-model-v1',
  modeledAt: '2026-12-25',
  academicYear: '2026/27',
  housing: {
    dormMonthly: { min: 300, max: 500, currency: 'USD' },
    rentalMonthly: { min: 600, max: 900, currency: 'USD' },
    notes: null,
  },
  food: {
    mealPlanMonthly: { min: 250, max: 350, currency: 'USD' },
    groceriesMonthly: { min: 200, max: 300, currency: 'USD' },
    notes: null,
  },
  environment: {
    utilitiesMonthly: { min: 80, max: 140, currency: 'USD' },
    transportMonthly: { min: 40, max: 70, currency: 'USD' },
    costOfLivingIndex: 90,
    climateNotes: [],
    notes: null,
  },
  source: null,
};

describe('indicative FX', () => {
  it('converts through the USD base table', () => {
    const eur = convertAmount(100, 'USD', 'EUR');
    expect(eur).not.toBeNull();
    expect(eur!).toBeGreaterThan(0);
    expect(convertAmount(eur!, 'EUR', 'USD')!).toBeCloseTo(100, 6);
  });

  it('returns null for unknown currencies instead of guessing', () => {
    expect(convertAmount(10, 'XXX', 'USD')).toBeNull();
    expect(convertRange({ min: 1, max: 2, currency: 'XXX' }, 'USD')).toBeNull();
  });

  it('keeps same-currency ranges unchanged', () => {
    const range = { min: 5, max: 9, currency: 'USD' };
    expect(convertRange(range, 'USD')).toEqual(range);
  });
});

describe('living-cost model arithmetic', () => {
  it('monthly total sums dorm + meal plan + utilities + transit by default', () => {
    expect(monthlyLivingRange(profile)).toEqual({ min: 670, max: 1060, currency: 'USD' });
  });

  it('honours rental/groceries options', () => {
    expect(monthlyLivingRange(profile, { housing: 'rental', food: 'groceries' })).toEqual({
      min: 920,
      max: 1410,
      currency: 'USD',
    });
  });

  it('annual range scales housing/food by academic months and utilities/transit by 12', () => {
    const annual = annualLivingRange(profile, { months: 9 });
    expect(annual).toEqual({ min: 300 * 9 + 250 * 9 + 80 * 12 + 40 * 12, max: 500 * 9 + 350 * 9 + 140 * 12 + 70 * 12, currency: 'USD' });
  });

  it('returns null rather than a partial sum when a component is missing', () => {
    const sparse: LivingCostProfile = {
      ...profile,
      housing: { dormMonthly: null, rentalMonthly: null, notes: null },
    };
    // All-or-nothing: a partial sum would understate the total, so it stays null.
    expect(monthlyLivingRange(sparse)).toBeNull();
  });
});

describe('annual total estimate', () => {
  it('adds tuition only when a conversion exists, and flags it', () => {
    const withTuition = estimateAnnualTotal({
      tuitionAnnual: { min: 1000, max: 1000, currency: 'USD' },
      living: profile,
    });
    expect(withTuition.includesTuition).toBe(true);
    expect(withTuition.total!.min).toBeGreaterThan(withTuition.living!.min);

    const withoutTuition = estimateAnnualTotal({ tuitionAnnual: null, living: profile });
    expect(withoutTuition.includesTuition).toBe(false);
    expect(withoutTuition.total).toEqual(withoutTuition.living);
    expect(withoutTuition.missing).toContain('tuition');
  });

  it('never invents a total when living costs are absent', () => {
    const estimate = estimateAnnualTotal({ tuitionAnnual: null, living: null });
    expect(estimate.total).toBeNull();
  });
});

function checkpoint(partial: Partial<Checkpoint>): Checkpoint {
  return {
    id: 'cp-test',
    name: 'Test',
    kind: 'compare',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
    queryString: '',
    targetPath: '/compare',
    institutions: [],
    notes: '',
    budgetAnnualUsd: null,
    currencyMode: 'local',
    periodMode: 'annual',
    ...partial,
  };
}

describe('checkpoint diff', () => {
  it('reports institution-only-in-each-side and budget delta', () => {
    const a = checkpoint({
      institutions: [
        { id: 'a1', name: 'A' },
        { id: 'a2', name: 'B' },
      ],
      budgetAnnualUsd: 20_000,
    });
    const b = checkpoint({
      institutions: [
        { id: 'a2', name: 'B' },
        { id: 'a3', name: 'C' },
      ],
      budgetAnnualUsd: 18_500,
    });
    const diff = diffCheckpoints(a, b);
    expect(diff.onlyInA.map((ref) => ref.id)).toEqual(['a1']);
    expect(diff.onlyInB.map((ref) => ref.id)).toEqual(['a3']);
    expect(diff.budgetDeltaUsd).toBe(-1500);
  });

  it('leaves budget delta null when either side has no budget', () => {
    const diff = diffCheckpoints(checkpoint({}), checkpoint({ budgetAnnualUsd: 5000 }));
    expect(diff.budgetDeltaUsd).toBeNull();
  });
});
