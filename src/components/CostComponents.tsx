import { useMemo, useState, type ReactNode } from 'react';
import type { CostRange, Institution, LivingCostProfile } from '../../shared/types';
import { methodologyText } from '../../shared/livingCosts';
import { formatDate, formatNumber } from '../lib/format';
import {
  annualLivingForDisplay,
  costBasisInfo,
  displayRange,
  estimateForRecord,
  formatRangeLocal,
  monthlyLivingForDisplay,
  resolveLivingCosts,
} from '../lib/costs';
import { useCostPreferences, type CostPeriod, type DisplayCurrency } from '../lib/preferences';
import { Badge, CostBasisBadge } from './Badge';
import { Missing, Notice } from './States';
import { SectionErrorBoundary } from '../ErrorBoundary';

function RangeCell({ range, periodNote }: { range: CostRange | null; periodNote?: string }) {
  const prefs = useCostPreferences();
  const shown = displayRange(range, prefs);
  if (!shown || !range) return <Missing>Not available</Missing>;
  return (
    <span>
      {shown.text}
      {periodNote ? <span className="cell-note"> {periodNote}</span> : null}
      {shown.converted ? <span className="cell-note"> (converted, indicative)</span> : null}
    </span>
  );
}

export function CostPrefsBar({ compact = false }: { compact?: boolean }) {
  const prefs = useCostPreferences();
  return (
    <fieldset className={`cost-prefs ${compact ? 'cost-prefs--compact' : ''}`}>
      <legend className="cost-prefs__legend">Cost display</legend>
      <label className="inline-select">
        <span>Currency</span>
        <select
          aria-label="Display currency for costs"
          value={prefs.currency}
          onChange={(event) => prefs.setCurrency(event.target.value as DisplayCurrency)}
        >
          <option value="local">Local (original)</option>
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
          <option value="GBP">GBP</option>
        </select>
      </label>
      <div className="scope-toggle scope-toggle--small" role="group" aria-label="Monthly or annual costs">
        <button
          type="button"
          aria-pressed={prefs.period === 'monthly'}
          className={prefs.period === 'monthly' ? 'scope-toggle__button scope-toggle__button--active' : 'scope-toggle__button'}
          onClick={() => prefs.setPeriod('monthly' as CostPeriod)}
        >
          Monthly
        </button>
        <button
          type="button"
          aria-pressed={prefs.period === 'annual'}
          className={prefs.period === 'annual' ? 'scope-toggle__button scope-toggle__button--active' : 'scope-toggle__button'}
          onClick={() => prefs.setPeriod('annual' as CostPeriod)}
        >
          Annual
        </button>
      </div>
      <label className="inline-select">
        <span>Academic months</span>
        <select
          aria-label="Academic months per year for annual costs"
          value={prefs.months}
          onChange={(event) => prefs.setMonths(Number(event.target.value) as 9 | 10 | 12)}
        >
          <option value={9}>9 months</option>
          <option value={10}>10 months</option>
          <option value={12}>12 months</option>
        </select>
      </label>
      <label className="inline-select">
        <span>Housing</span>
        <select aria-label="Housing option" value={prefs.housing} onChange={(event) => prefs.setHousing(event.target.value as 'dorm' | 'rental')}>
          <option value="dorm">Dormitory</option>
          <option value="rental">Off-campus rental</option>
        </select>
      </label>
      <label className="inline-select">
        <span>Food</span>
        <select aria-label="Food option" value={prefs.food} onChange={(event) => prefs.setFood(event.target.value as 'mealPlan' | 'groceries')}>
          <option value="mealPlan">Meal plan</option>
          <option value="groceries">Groceries</option>
        </select>
      </label>
    </fieldset>
  );
}

function CostRow({ label, range, note }: { label: string; range: CostRange | null; note?: ReactNode }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>
        <RangeCell range={range} />
        {note ? <span className="cell-note"> {note}</span> : null}
      </td>
    </tr>
  );
}

export function LivingCostBreakdown({ profile }: { profile: LivingCostProfile }) {
  const prefs = useCostPreferences();
  const basis = costBasisInfo(profile.basis);
  return (
    <div className="cost-breakdown">
      <div className="badge-row">
        <CostBasisBadge basis={profile.basis} />
        <Badge tone="outline" title={methodologyText(profile.methodology)}>
          {profile.academicYear} · modeled {formatDate(profile.modeledAt)}
        </Badge>
        {profile.environment.costOfLivingIndex !== null ? (
          <Badge tone="muted" title="Cost-of-living index (world = 100) from the living-cost model">
            COL index {profile.environment.costOfLivingIndex}
          </Badge>
        ) : null}
      </div>
      <div className="table-scroll">
        <table className="data-table cost-table">
          <caption className="visually-hidden">
            Housing, food and environment costs ({basis.label.toLowerCase()}), per month unless stated.
          </caption>
          <tbody>
            <CostRow label="Housing — on-campus dormitory (monthly)" range={profile.housing.dormMonthly} />
            <CostRow label="Housing — off-campus rental share (monthly)" range={profile.housing.rentalMonthly} />
            <CostRow label="Food — campus meal plan (monthly)" range={profile.food.mealPlanMonthly} />
            <CostRow label="Food — groceries & dining (monthly)" range={profile.food.groceriesMonthly} />
            <CostRow label="Utilities, heating/cooling, internet (monthly)" range={profile.environment.utilitiesMonthly} />
            <CostRow label="Local transit (monthly)" range={profile.environment.transportMonthly} />
            <tr className="cost-table__total">
              <th scope="row">
                {prefs.period === 'monthly' ? 'Living total (monthly)' : `Living total (annual, ${prefs.months}-month academic year)`}
              </th>
              <td>
                <RangeCell
                  range={
                    prefs.period === 'monthly'
                      ? monthlyLivingForDisplay(profile, prefs)?.range ?? null
                      : annualLivingForDisplay(profile, prefs)?.range ?? null
                  }
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {profile.housing.notes ? <p className="cell-note">{profile.housing.notes}</p> : null}
      {profile.food.notes ? <p className="cell-note">{profile.food.notes}</p> : null}
      {profile.environment.climateNotes.length > 0 ? (
        <div className="climate-notes">
          <h4>Climate & seasonality</h4>
          <ul>
            {profile.environment.climateNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <details className="data-notes">
        <summary>Methodology and data lineage</summary>
        <p>{methodologyText(profile.methodology)}</p>
        <p className="cell-note">
          Annual housing/food uses {prefs.months} academic months; utilities and transit use 12 months. Figures are
          ranges for one student. Pattern of the estimate: country band × city tier, converted at the bundled
          indicative FX table (dated — not live rates).
        </p>
        {profile.source ? (
          <p className="cell-note">
            Source:{' '}
            <a href={profile.source.url} target="_blank" rel="noopener noreferrer">
              {profile.source.title}
            </a>{' '}
            ({profile.source.publisher}, read {formatDate(profile.source.retrievedAt)})
          </p>
        ) : null}
      </details>
    </div>
  );
}

export function CostCalculator({ institution }: { institution: Institution }) {
  const prefs = useCostPreferences();
  const [tuitionText, setTuitionText] = useState('');
  const estimate = useMemo(() => {
    const parsed = Number(tuitionText.replace(/[^0-9.]/g, ''));
    const override =
      tuitionText.trim() && Number.isFinite(parsed) && parsed > 0
        ? { min: parsed, max: parsed, currency: estimateCurrency(institution) }
        : undefined;
    return estimateForRecord(institution, prefs, override);
  }, [institution, prefs, tuitionText]);

  const tuitionShown = displayRange(estimate.tuition, prefs);
  return (
    <div className="cost-calculator">
      <h3>Total estimated cost calculator</h3>
      <p className="cell-note">
        Tuition is included only when a per-year fee fact exists (or you enter one below). Living costs use your
        display preferences above. Missing tuition is never treated as free.
      </p>
      <div className="calculator-grid">
        <label className="field">
          <span>Your tuition figure (optional override)</span>
          <input
            type="text"
            inputMode="decimal"
            value={tuitionText}
            onChange={(event) => setTuitionText(event.target.value)}
            placeholder={
              tuitionShown ? `Directory figure: ${tuitionShown.text}/year` : 'e.g. 12000 (per year, profile currency)'
            }
            aria-label="Tuition override per year"
          />
          <span className="field-note">Leave blank to use the source-checked per-year fee, if any.</span>
        </label>
        <dl className="calculator-rows">
          <div>
            <dt>Tuition (per year)</dt>
            <dd>
              {tuitionShown ? (
                <>
                  {tuitionShown.text}
                  {tuitionShown.converted ? ' (converted, indicative)' : ''}
                </>
              ) : (
                <Missing>Not available — excluded from total</Missing>
              )}
            </dd>
          </div>
          <div>
            <dt>Living costs (annual estimate)</dt>
            <dd>
              {estimate.livingDisplay ? estimate.livingDisplay.text : <Missing>Not available</Missing>}
              {estimate.livingDisplay?.converted ? ' (converted, indicative)' : ''}
            </dd>
          </div>
          <div className="calculator-rows__total">
            <dt>Estimated annual total</dt>
            <dd>
              {estimate.totalDisplay ? (
                <>
                  <strong>{estimate.totalDisplay.text}</strong>
                  {estimate.totalDisplay.converted ? ' (converted, indicative)' : ''}
                </>
              ) : (
                <Missing>Cannot be estimated from available figures</Missing>
              )}
            </dd>
          </div>
        </dl>
      </div>
      <p className="cell-note">
        {estimate.includesTuition
          ? 'Total includes tuition + living costs.'
          : 'Total is living costs only — tuition is missing, not zero.'}{' '}
        Living-cost basis: {costBasisInfo(estimate.profile.basis).label.toLowerCase()}. Converted amounts use the
        bundled indicative FX table — verify a current rate before budgeting.
      </p>
    </div>
  );
}

function estimateCurrency(institution: Institution): string {
  const profile = institution.livingCosts;
  return profile?.currency ?? 'USD';
}

export function LivingCostsSection({ institution }: { institution: Institution }) {
  const profile = resolveLivingCosts(institution);
  return (
    <SectionErrorBoundary title="Living costs could not be displayed">
      <section id="living-costs" className="profile-section" aria-labelledby="living-title">
        <h2 id="living-title">Living costs: housing, food &amp; environment</h2>
        <p className="section-sub">
          Structured estimates for budgeting study abroad. "Modeled estimate" figures come from UniScope's published
          model — they are not prices quoted by the institution. Source-checked figures link to the page they were read
          from.
        </p>
        <CostPrefsBar />
        <LivingCostBreakdown profile={profile} />
        <CostCalculator institution={institution} />
        {!institution.livingCosts ? (
          <Notice tone="info" title="Modeled fallback for this snapshot">
            <p>
              This saved snapshot predates stored living-cost profiles, so the figures above are modeled from country
              and city at view time and labeled as such.
            </p>
          </Notice>
        ) : null}
      </section>
    </SectionErrorBoundary>
  );
}

export function LivingCostChip({ profile }: { profile: LivingCostProfile | null | undefined }) {
  const prefs = useCostPreferences();
  if (!profile) return null;
  const annual = annualLivingForDisplay(profile, prefs);
  if (!annual) return null;
  return (
    <span className="living-chip" title={costBasisInfo(profile.basis).description}>
      Est. living <strong>{annual.text}</strong>/yr · {costBasisInfo(profile.basis).label}
      {annual.converted ? ' (indicative FX)' : ''}
    </span>
  );
}

export { formatRangeLocal };
export type { CostRange };
