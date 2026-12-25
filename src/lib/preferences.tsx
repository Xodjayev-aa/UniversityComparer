import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { FoodChoice, HousingChoice } from '../../shared/livingCosts';

export type DisplayCurrency = 'local' | 'USD' | 'EUR' | 'GBP';
export type CostPeriod = 'monthly' | 'annual';

export interface CostPreferences {
  currency: DisplayCurrency;
  period: CostPeriod;
  /** Academic-year months for annualising housing/food (utilities use 12). */
  months: 9 | 10 | 12;
  housing: HousingChoice;
  food: FoodChoice;
}

export const DEFAULT_COST_PREFERENCES: CostPreferences = {
  currency: 'local',
  period: 'annual',
  months: 9,
  housing: 'dorm',
  food: 'mealPlan',
};

const STORAGE_KEY = 'uniscope.costPrefs.v1';

function parsePreferences(raw: string | null): CostPreferences {
  if (!raw) return DEFAULT_COST_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<CostPreferences>;
    return {
      currency:
        parsed.currency === 'USD' || parsed.currency === 'EUR' || parsed.currency === 'GBP' || parsed.currency === 'local'
          ? parsed.currency
          : 'local',
      period: parsed.period === 'monthly' ? 'monthly' : 'annual',
      months: parsed.months === 10 || parsed.months === 12 ? parsed.months : 9,
      housing: parsed.housing === 'rental' ? 'rental' : 'dorm',
      food: parsed.food === 'groceries' ? 'groceries' : 'mealPlan',
    };
  } catch {
    return DEFAULT_COST_PREFERENCES;
  }
}

function loadPreferences(): CostPreferences {
  if (typeof window === 'undefined') return DEFAULT_COST_PREFERENCES;
  try {
    return parsePreferences(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_COST_PREFERENCES;
  }
}

interface CostPreferencesState extends CostPreferences {
  setCurrency: (currency: DisplayCurrency) => void;
  setPeriod: (period: CostPeriod) => void;
  setMonths: (months: 9 | 10 | 12) => void;
  setHousing: (housing: HousingChoice) => void;
  setFood: (food: FoodChoice) => void;
}

const FALLBACK_STATE: CostPreferencesState = {
  ...DEFAULT_COST_PREFERENCES,
  setCurrency: () => undefined,
  setPeriod: () => undefined,
  setMonths: () => undefined,
  setHousing: () => undefined,
  setFood: () => undefined,
};

const CostPreferencesContext = createContext<CostPreferencesState>(FALLBACK_STATE);

export function CostPreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<CostPreferences>(loadPreferences);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // storage blocked (private mode): preferences simply do not persist
    }
  }, [prefs]);

  const value = useMemo<CostPreferencesState>(
    () => ({
      ...prefs,
      setCurrency: (currency) => setPrefs((current) => ({ ...current, currency })),
      setPeriod: (period) => setPrefs((current) => ({ ...current, period })),
      setMonths: (months) => setPrefs((current) => ({ ...current, months })),
      setHousing: (housing) => setPrefs((current) => ({ ...current, housing })),
      setFood: (food) => setPrefs((current) => ({ ...current, food })),
    }),
    [prefs],
  );

  return <CostPreferencesContext.Provider value={value}>{children}</CostPreferencesContext.Provider>;
}

/** Returns sensible defaults when no provider is mounted (unit tests). */
export function useCostPreferences(): CostPreferencesState {
  return useContext(CostPreferencesContext);
}

export function useSetCostPreferences(): Pick<
  CostPreferencesState,
  'setCurrency' | 'setPeriod' | 'setMonths' | 'setHousing' | 'setFood'
> {
  const state = useCostPreferences();
  const { setCurrency, setPeriod, setMonths, setHousing, setFood } = state;
  return useMemo(
    () => ({ setCurrency, setPeriod, setMonths, setHousing, setFood }),
    [setCurrency, setPeriod, setMonths, setHousing, setFood],
  );
}

export function useCostPreferenceUpdater(): (patch: Partial<CostPreferences>) => void {
  const state = useCostPreferences();
  return useCallback(
    (patch: Partial<CostPreferences>) => {
      if (patch.currency) state.setCurrency(patch.currency);
      if (patch.period) state.setPeriod(patch.period);
      if (patch.months) state.setMonths(patch.months);
      if (patch.housing) state.setHousing(patch.housing);
      if (patch.food) state.setFood(patch.food);
    },
    [state],
  );
}
