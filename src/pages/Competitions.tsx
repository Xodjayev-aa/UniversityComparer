import { useMemo, useState, type DragEvent as ReactDragEvent } from 'react';
import {
  COMPETITIONS,
  COMPETITION_SUBJECTS,
  EMPTY_COMPETITION_FILTERS,
  competitionById,
  competitionSubjectLabel,
  competitionTiming,
  filterCompetitions,
  type Competition,
  type CompetitionFilterValues,
  type CompetitionTiming,
} from '../../shared/competitions';
import { usePageTitle } from '../lib/hooks';
import { formatDate } from '../lib/format';
import {
  COMPETITION_DND_TYPE,
  PORTFOLIO_ITEM_DND_TYPE,
  PORTFOLIO_STATUS_LABELS,
  RESULT_AWARD_SUGGESTIONS,
  isCompletedPortfolioItem,
  portfolioSectionForStatus,
  usePortfolio,
  type PortfolioItem,
  type PortfolioStatus,
} from '../lib/portfolio';
import { buildPortfolioCsv, buildPortfolioMarkdown, downloadText, exportFilename } from '../lib/export';
import { Badge } from '../components/Badge';
import { EmptyBlock, Notice } from '../components/States';

const FORMAT_LABELS: Record<Competition['format'], string> = {
  online: 'Online',
  offline: 'In person',
  hybrid: 'Hybrid',
};

const ELIGIBILITY_LABELS: Record<Competition['eligibilityKind'], string> = {
  global: 'Global entry',
  'national-team': 'Via national team',
  'country-specific': 'Country-specific',
};

const AUDIENCE_OPTIONS = [
  { id: 'primary', label: 'Primary school' },
  { id: 'middle', label: 'Middle school' },
  { id: 'high', label: 'High school' },
  { id: 'undergrad', label: 'Undergraduate' },
  { id: 'open', label: 'Open to all ages' },
];

function timingBadge(timing: CompetitionTiming, competition: Competition) {
  switch (timing.status) {
    case 'closing-soon':
      return (
        <Badge tone="caution">
          {timing.daysLeft === 0 ? 'Deadline today' : `Closes in ${timing.daysLeft} ${timing.daysLeft === 1 ? 'day' : 'days'}`}
        </Badge>
      );
    case 'open':
      return <Badge tone="positive">Open{timing.daysLeft !== null ? ` · ${timing.daysLeft} days left` : ''}</Badge>;
    case 'upcoming':
      return <Badge tone="neutral">Opens {competition.opensAt ? formatDate(competition.opensAt) : 'soon'}</Badge>;
    case 'closed':
      return <Badge tone="muted">Closed {competition.deadline ? formatDate(competition.deadline) : ''}</Badge>;
    default:
      return <Badge tone="muted">Dates to be announced</Badge>;
  }
}

function CompetitionCard({
  competition,
  today,
  inPortfolio,
  onAdd,
  onRemove,
}: {
  competition: Competition;
  today: Date;
  inPortfolio: boolean;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const timing = competitionTiming(competition, today);
  return (
    <article
      className="competition-card"
      draggable
      onDragStart={(event) => {
        try {
          event.dataTransfer?.setData(COMPETITION_DND_TYPE, competition.id);
          event.dataTransfer?.setData('text/plain', competition.id);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
        } catch {
          // Drag is a convenience only — the Add button always works.
        }
      }}
    >
      <div className="competition-card__head">
        <h3>
          <a href={competition.url} target="_blank" rel="noreferrer noopener">
            {competition.name}
          </a>
        </h3>
        {timingBadge(timing, competition)}
      </div>
      <p className="cell-note competition-card__org">
        by {competition.organizer} ·{' '}
        {competition.basis === 'official-source-checked'
          ? `Official details checked ${formatDate(competition.verifiedAt)}`
          : `Reported — confirm on the official site (checked ${formatDate(competition.verifiedAt)})`}
      </p>

      <div className="badge-row">
        <Badge tone={competition.feeKind === 'free' ? 'positive' : 'caution'}>
          {competition.feeKind === 'free' ? 'Free entry' : 'Paid entry'}
        </Badge>
        <Badge tone="outline">{FORMAT_LABELS[competition.format]}</Badge>
        <Badge tone="muted">{ELIGIBILITY_LABELS[competition.eligibilityKind]}</Badge>
        {competition.subjects.map((subject) => (
          <Badge key={subject} tone="muted">
            {competitionSubjectLabel(subject)}
          </Badge>
        ))}
      </div>

      <p className="competition-card__blurb">{competition.blurb}</p>

      <dl className="fact-dl competition-card__facts">
        <div>
          <dt>Deadline</dt>
          <dd>
            {competition.deadline ? formatDate(competition.deadline) : 'Not announced'}
            <span className="cell-note"> — {competition.deadlineText}</span>
          </dd>
        </div>
        <div>
          <dt>Who can enter</dt>
          <dd>{competition.audienceText}</dd>
        </div>
        <div>
          <dt>Teams</dt>
          <dd>{competition.teamText}</dd>
        </div>
        <div>
          <dt>Cost</dt>
          <dd>{competition.feeText}</dd>
        </div>
        <div>
          <dt>Eligibility</dt>
          <dd>{competition.eligibilityNote}</dd>
        </div>
        {competition.formatNote ? (
          <div>
            <dt>Format note</dt>
            <dd>{competition.formatNote}</dd>
          </div>
        ) : null}
      </dl>

      <div className="competition-card__actions">
        <span className="cell-note competition-card__drag-hint" aria-hidden="true">
          ⠿ drag into portfolio
        </span>
        <a
          className="button button--secondary button--small"
          href={competition.url}
          target="_blank"
          rel="noreferrer noopener"
        >
          Official site <span aria-hidden="true">↗</span>
        </a>
        {inPortfolio ? (
          <>
            <Badge tone="positive">In my portfolio ✓</Badge>
            <button
              type="button"
              className="button button--ghost button--small"
              onClick={() => onRemove(competition.id)}
              aria-label={`Remove ${competition.name} from my portfolio`}
            >
              Remove
            </button>
          </>
        ) : (
          <button
            type="button"
            className="button button--primary button--small"
            onClick={() => onAdd(competition.id)}
          >
            + Add to my portfolio
          </button>
        )}
      </div>
    </article>
  );
}

export function CompetitionsPage() {
  usePageTitle('Competitions & portfolio');
  const portfolio = usePortfolio();
  const today = useMemo(() => new Date(), []);
  const [filters, setFilters] = useState<CompetitionFilterValues>(EMPTY_COMPETITION_FILTERS);
  const [includeNotes, setIncludeNotes] = useState(false);
  // University Portfolio PDF defaults to completed entries only; this opt-in
  // adds the planned / in-progress list to the same PDF.
  const [includePlannedInPdf, setIncludePlannedInPdf] = useState(false);
  const [message, setMessage] = useState('');
  const [dropActive, setDropActive] = useState(false);
  const [dragItemId, setDragItemId] = useState<string | null>(null);
  const [insertTarget, setInsertTarget] = useState<{ id: string; position: 'before' | 'after' } | null>(null);

  const results = useMemo(
    () => filterCompetitions(COMPETITIONS, filters, today),
    [filters, today],
  );

  const filterActive =
    filters.query || filters.subject || filters.format || filters.fee || filters.audience || filters.eligibility;

  // Display order follows the stored portfolio order (drag to reorder);
  // the Markdown/CSV/PDF builders sort by deadline themselves.
  const portfolioRows = useMemo(
    () =>
      portfolio.items
        .map((item) => ({ item, competition: competitionById(item.competitionId) }))
        .filter(
          (row): row is { item: (typeof portfolio.items)[number]; competition: Competition } =>
            Boolean(row.competition),
        ),
    [portfolio.items],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<PortfolioStatus, number> = { interested: 0, registered: 0, working: 0, submitted: 0 };
    for (const { item } of portfolioRows) counts[item.status] += 1;
    return counts;
  }, [portfolioRows]);

  // Two university-facing lists, each in stored (drag) order: the season plan
  // vs. achievements. Changing an item's status moves it between the lists.
  const plannedRows = useMemo(
    () => portfolioRows.filter((row) => !isCompletedPortfolioItem(row.item)),
    [portfolioRows],
  );
  const completedRows = useMemo(
    () => portfolioRows.filter((row) => isCompletedPortfolioItem(row.item)),
    [portfolioRows],
  );

  // PDF rows: completed only by default; opt-in adds planned after completed.
  const pdfRows = useMemo(
    () => (includePlannedInPdf ? [...completedRows, ...plannedRows] : completedRows),
    [includePlannedInPdf, completedRows, plannedRows],
  );
  const pdfEnabled = pdfRows.length > 0;

  const sectionForId = (competitionId: string) => {
    const item = portfolio.items.find((entry) => entry.competitionId === competitionId);
    return item ? portfolioSectionForStatus(item.status) : null;
  };

  const freeCount = COMPETITIONS.filter((competition) => competition.feeKind === 'free').length;
  const onlineCount = COMPETITIONS.filter((competition) => competition.format === 'online').length;

  const setFilter = (patch: Partial<CompetitionFilterValues>) => setFilters((current) => ({ ...current, ...patch }));

  const exportPortfolio = (kind: 'md' | 'csv') => {
    if (portfolioRows.length === 0) return;
    if (kind === 'md') {
      downloadText(
        exportFilename('uniscope-competition-portfolio', 'md'),
        buildPortfolioMarkdown(portfolioRows, includeNotes),
        'text/markdown',
      );
    } else {
      downloadText(
        exportFilename('uniscope-competition-portfolio', 'csv'),
        buildPortfolioCsv(portfolioRows, includeNotes),
        'text/csv',
      );
    }
    setMessage(
      includeNotes
        ? 'Portfolio exported to this device, including your private notes.'
        : 'Portfolio exported to this device. Private notes were left out.',
    );
  };

  const transferGet = (event: ReactDragEvent, type: string): string => {
    try {
      return event.dataTransfer.getData(type);
    } catch {
      return '';
    }
  };

  const transferTypes = (event: ReactDragEvent): string[] => {
    try {
      return Array.from(event.dataTransfer.types ?? []);
    } catch {
      return [];
    }
  };

  const handleDropZoneDragOver = (event: ReactDragEvent) => {
    const types = transferTypes(event);
    if (types.includes(COMPETITION_DND_TYPE) || types.includes('text/plain')) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      setDropActive(true);
    }
  };

  const handleDropZoneDrop = (event: ReactDragEvent) => {
    event.preventDefault();
    setDropActive(false);
    const id = transferGet(event, COMPETITION_DND_TYPE) || transferGet(event, 'text/plain');
    if (id && competitionById(id) && !portfolio.has(id)) {
      portfolio.add(id);
      setMessage('Added to your portfolio. Drag portfolio items by their titles to reorder them.');
    }
  };

  const handleItemDragStart = (event: ReactDragEvent, competitionId: string) => {
    const target = event.target as HTMLElement;
    // Interactive children (links, selects, notes) stay fully usable — drag starts anywhere else on the item.
    if (target.closest('button, select, textarea, a, input, label')) {
      event.preventDefault();
      return;
    }
    try {
      event.dataTransfer.setData(PORTFOLIO_ITEM_DND_TYPE, competitionId);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    } catch {
      // Reorder is a convenience — status/notes controls always work.
    }
    setDragItemId(competitionId);
  };

  const handleItemDragOver = (event: ReactDragEvent, targetId: string) => {
    if (!transferTypes(event).includes(PORTFOLIO_ITEM_DND_TYPE)) return;
    // Reordering stays within one list: a planned item cannot be dragged
    // into Completed (change its status instead), and vice versa.
    if (dragItemId && sectionForId(dragItemId) !== sectionForId(targetId)) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    setInsertTarget((current) =>
      current?.id === targetId && current.position === position ? current : { id: targetId, position },
    );
  };

  const handleItemDrop = (event: ReactDragEvent, targetId: string) => {
    // A competition-card drag dropped on an item belongs to the outer
    // drop zone (add), so let it bubble instead of swallowing it here.
    if (transferTypes(event).includes(COMPETITION_DND_TYPE)) return;
    event.preventDefault();
    event.stopPropagation();
    const dragId = transferGet(event, PORTFOLIO_ITEM_DND_TYPE) || dragItemId;
    if (
      dragId &&
      dragId !== targetId &&
      sectionForId(dragId) === sectionForId(targetId)
    ) {
      portfolio.reorder(dragId, targetId, insertTarget?.position ?? 'after');
    }
    setDragItemId(null);
    setInsertTarget(null);
  };

  const clearItemDrag = () => {
    setDragItemId(null);
    setInsertTarget(null);
  };

  const renderPortfolioItem = ({ item, competition }: { item: PortfolioItem; competition: Competition }) => {
    const timing = competitionTiming(competition, today);
    const completed = isCompletedPortfolioItem(item);
    return (
      <li
        className={[
          'portfolio-item',
          dragItemId === item.competitionId ? 'portfolio-item--dragging' : '',
          insertTarget?.id === item.competitionId
            ? insertTarget.position === 'before'
              ? 'portfolio-item--insert-before'
              : 'portfolio-item--insert-after'
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
        key={item.competitionId}
        draggable
        onDragStart={(event) => handleItemDragStart(event, item.competitionId)}
        onDragOver={(event) => handleItemDragOver(event, item.competitionId)}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setInsertTarget((current) => (current?.id === item.competitionId ? null : current));
          }
        }}
        onDrop={(event) => handleItemDrop(event, item.competitionId)}
        onDragEnd={clearItemDrag}
      >
        <div className="portfolio-item__head">
          <span className="portfolio-item__grip" aria-hidden="true">
            ⠿
          </span>
          <h3>
            <a href={competition.url} target="_blank" rel="noreferrer noopener">
              {competition.name}
            </a>
          </h3>
          {timingBadge(timing, competition)}
        </div>
        <p className="cell-note">
          {competition.deadline
            ? `Deadline ${formatDate(competition.deadline)} — ${competition.deadlineText}`
            : competition.deadlineText}
        </p>
        <div className="portfolio-item__controls">
          <label className="inline-select">
            <span>Status</span>
            <select
              aria-label={`Portfolio status for ${competition.name}`}
              value={item.status}
              onChange={(event) =>
                portfolio.update(item.competitionId, { status: event.target.value as PortfolioStatus })
              }
            >
              {(Object.keys(PORTFOLIO_STATUS_LABELS) as PortfolioStatus[]).map((status) => (
                <option key={status} value={status}>
                  {PORTFOLIO_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => portfolio.remove(item.competitionId)}
            aria-label={`Remove ${competition.name} from my portfolio`}
          >
            Remove
          </button>
        </div>
        {completed ? (
          <div className="portfolio-item__completion">
            <p className="cell-note portfolio-item__completion-note">
              Completed — add the details an admissions reader can verify (optional, stored on this device):
            </p>
            <div className="portfolio-item__completion-grid">
              <div className="field">
                <label htmlFor={`portfolio-year-${competition.id}`}>Year completed</label>
                <input
                  id={`portfolio-year-${competition.id}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="2026"
                  value={item.yearCompleted ?? ''}
                  onChange={(event) =>
                    portfolio.update(item.competitionId, { yearCompleted: event.target.value })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor={`portfolio-result-${competition.id}`}>Result / Award</label>
                <input
                  id={`portfolio-result-${competition.id}`}
                  type="text"
                  autoComplete="off"
                  maxLength={120}
                  list="portfolio-result-suggestions"
                  placeholder="e.g. Gold Medal"
                  value={item.resultAward ?? ''}
                  onChange={(event) =>
                    portfolio.update(item.competitionId, { resultAward: event.target.value })
                  }
                />
              </div>
              <div className="field portfolio-item__completion-link">
                <label htmlFor={`portfolio-link-${competition.id}`}>Project / Certificate link</label>
                <input
                  id={`portfolio-link-${competition.id}`}
                  type="url"
                  autoComplete="off"
                  placeholder="https://…"
                  value={item.projectLink ?? ''}
                  onChange={(event) =>
                    portfolio.update(item.competitionId, { projectLink: event.target.value })
                  }
                />
              </div>
            </div>
          </div>
        ) : null}
        <div className="field portfolio-item__note">
          <label htmlFor={`portfolio-note-${competition.id}`}>My notes (private — stays on this device)</label>
          <textarea
            id={`portfolio-note-${competition.id}`}
            rows={2}
            value={item.note}
            placeholder="Idea, team, what to prepare, links…"
            onChange={(event) => portfolio.update(item.competitionId, { note: event.target.value })}
          />
        </div>
      </li>
    );
  };

  return (
    <div className="container page">
      {portfolio.items.length > 0 ? (
        <div className="page-top-row page-top-row--end">
          <a className="text-link" href="#portfolio">
            My portfolio ({portfolio.items.length}) ↓
          </a>
        </div>
      ) : null}

      <div className="page-head">
        <p className="eyebrow">Competitions &amp; portfolio</p>
        <h1>Free competitions worth your time</h1>
        <p className="page-sub">
          Olympiads, hackathons and challenges that charge <strong>no entry fee</strong> — checked against organizer
          pages on 25 December 2026, with the catch (if any) stated plainly: travel to finals, a school supervisor,
          a national-team selection round, or one honest paid example. Add the ones you’ll enter to your portfolio
          and export your deadline checklist.
        </p>
      </div>

      <p className="cell-note comp-stats" role="status">
        {COMPETITIONS.length} competitions listed · {freeCount} with free entry · {onlineCount} fully online ·{' '}
        {results.length} match your filters · Competition data checked 25 Dec 2026
      </p>

      <Notice tone="info" title="Data & storage notice">
        <p>
          Your portfolio is stored <strong>only on this device</strong> (browser storage) — use Export (Markdown, CSV
          or PDF) to save or share a copy. Nothing is uploaded. The shareable University Portfolio PDF includes only
          “Submitted / Completed” entries by default (year, result and certificate link included); tick “Include
          planned…” if you want your plan in the same PDF. National-team competitions (like IMO, IOI and IOAI)
          have no direct entry: you qualify through your country’s local olympiad first.
        </p>
      </Notice>

      <form
        className="comp-filters"
        aria-label="Filter competitions"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="field comp-filters__search">
          <label htmlFor="comp-query">Search competitions</label>
          <input
            id="comp-query"
            type="search"
            value={filters.query}
            onChange={(event) => setFilter({ query: event.target.value })}
            placeholder="Try “physics”, “video” or “NASA”…"
          />
        </div>
        <div className="field">
          <label htmlFor="comp-subject">Subject</label>
          <select id="comp-subject" value={filters.subject} onChange={(event) => setFilter({ subject: event.target.value })}>
            <option value="">Any subject</option>
            {COMPETITION_SUBJECTS.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="comp-format">Format</label>
          <select id="comp-format" value={filters.format} onChange={(event) => setFilter({ format: event.target.value })}>
            <option value="">Online or in person</option>
            <option value="online">Online only</option>
            <option value="offline">In person</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="comp-fee">Entry fee</label>
          <select id="comp-fee" value={filters.fee} onChange={(event) => setFilter({ fee: event.target.value })}>
            <option value="">Free or paid</option>
            <option value="free">Free entry only</option>
            <option value="paid">Paid entry</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="comp-audience">Who can enter</label>
          <select
            id="comp-audience"
            value={filters.audience}
            onChange={(event) => setFilter({ audience: event.target.value })}
          >
            <option value="">Any age</option>
            {AUDIENCE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="comp-eligibility">Eligibility</label>
          <select
            id="comp-eligibility"
            value={filters.eligibility}
            onChange={(event) => setFilter({ eligibility: event.target.value })}
          >
            <option value="">Anywhere</option>
            <option value="global">Open globally (direct entry)</option>
            <option value="national-team">Through a national team</option>
            <option value="country-specific">One country only</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="comp-sort">Sort</label>
          <select
            id="comp-sort"
            value={filters.sort}
            onChange={(event) => setFilter({ sort: event.target.value as CompetitionFilterValues['sort'] })}
          >
            <option value="deadline">Deadline soonest</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        {filterActive ? (
          <button type="button" className="button button--ghost button--small" onClick={() => setFilters(EMPTY_COMPETITION_FILTERS)}>
            Clear filters
          </button>
        ) : null}
      </form>

      {results.length > 0 ? (
        <div className="competition-grid">
          {results.map((competition) => (
            <CompetitionCard
              key={competition.id}
              competition={competition}
              today={today}
              inPortfolio={portfolio.has(competition.id)}
              onAdd={(id) => {
                portfolio.add(id);
                setMessage(`Added to your portfolio. It is saved on this device — scroll down to plan it.`);
              }}
              onRemove={(id) => portfolio.remove(id)}
            />
          ))}
        </div>
      ) : (
        <EmptyBlock
          title="No competitions match those filters"
          action={
            <button
              type="button"
              className="button button--secondary"
              onClick={() => setFilters(EMPTY_COMPETITION_FILTERS)}
            >
              Clear filters
            </button>
          }
        >
          <p>Try removing the subject or eligibility filter — national-team olympiads (IMO, IOI, IOAI) are reached through your country’s selection rounds, not direct entry.</p>
        </EmptyBlock>
      )}

      <section id="portfolio" className="portfolio-section" aria-labelledby="portfolio-title">
        <div className="section-head">
          <p className="eyebrow">Application tracker</p>
          <h2 id="portfolio-title">My portfolio ({portfolio.items.length})</h2>
          <p className="section-sub">
            Two lists: <strong>Planned / In progress</strong> is your season plan, and{' '}
            <strong>Completed (Portfolio)</strong> holds what you have actually submitted — that completed list is
            your shareable University Portfolio PDF by default. Track each competition from “Interested” to
            “Submitted / Completed”, keep draft notes (private, on this device), and export your checklist.
          </p>
        </div>

        {portfolio.items.length > 0 ? (
          <p className="cell-note" role="status">
            {plannedRows.length} planned / in progress · {completedRows.length} completed (Portfolio)
            {statusCounts.registered + statusCounts.working + statusCounts.submitted > 0 ? (
              <>
                {' · '}
                {statusCounts.interested > 0 ? `${statusCounts.interested} interested · ` : ''}
                {statusCounts.registered > 0 ? `${statusCounts.registered} registered · ` : ''}
                {statusCounts.working > 0 ? `${statusCounts.working} in progress · ` : ''}
                {statusCounts.submitted > 0 ? `${statusCounts.submitted} submitted / completed` : ''}
              </>
            ) : (
              ' — nothing registered yet, pick a competition above and mark it once you enter.'
            )}
          </p>
        ) : null}

        {portfolioRows.length > 0 ? (
          <div
            className={`portfolio-dropzone${dropActive ? ' portfolio-dropzone--active' : ''}`}
            onDragOver={handleDropZoneDragOver}
            onDragEnter={handleDropZoneDragOver}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false);
            }}
            onDrop={handleDropZoneDrop}
          >
            <p className="cell-note portfolio-dropzone__hint">
              Drag a competition card here to add it to Planned / In progress — or use “+ Add to my portfolio” on any
              card. Drag an item within its own list to reorder it; change its status to move it between lists.
            </p>
            <datalist id="portfolio-result-suggestions">
              {RESULT_AWARD_SUGGESTIONS.map((suggestion) => (
                <option key={suggestion} value={suggestion} />
              ))}
            </datalist>

            <section className="portfolio-group portfolio-group--planned" aria-labelledby="portfolio-planned-title">
              <div className="portfolio-group__head">
                <h3 id="portfolio-planned-title">Planned / In progress ({plannedRows.length})</h3>
                <p className="cell-note">
                  Interested · Registered · Working on it — your season plan. These are excluded from the University
                  Portfolio PDF unless you tick “Include planned…” below.
                </p>
              </div>
              {plannedRows.length > 0 ? (
                <ul className="portfolio-list">{plannedRows.map(renderPortfolioItem)}</ul>
              ) : (
                <p className="portfolio-group__empty">
                  Nothing planned yet — add a competition above and it will appear here.
                </p>
              )}
            </section>

            <section className="portfolio-group portfolio-group--completed" aria-labelledby="portfolio-completed-title">
              <div className="portfolio-group__head">
                <h3 id="portfolio-completed-title">Completed (Portfolio) ({completedRows.length})</h3>
                <p className="cell-note">
                  Submitted / Completed — these entries form your University Portfolio PDF by default. Add the year,
                  result and project/certificate link for each one.
                </p>
              </div>
              {completedRows.length > 0 ? (
                <ul className="portfolio-list">{completedRows.map(renderPortfolioItem)}</ul>
              ) : (
                <p className="portfolio-group__empty">
                  No completed entries yet. When you submit an entry, change its status to “Submitted / Completed”
                  and it moves here.
                </p>
              )}
            </section>
          </div>
        ) : (
          <div
            className={`portfolio-dropzone portfolio-dropzone--empty${dropActive ? ' portfolio-dropzone--active' : ''}`}
            onDragOver={handleDropZoneDragOver}
            onDragEnter={handleDropZoneDragOver}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false);
            }}
            onDrop={handleDropZoneDrop}
          >
          <EmptyBlock title="Your portfolio is empty">
            <p>
              Browse the competitions above: tap <strong>“Add to my portfolio”</strong> on a card, or drag the card
              into this box. A good season plan is 3–5 competitions with dates you can actually hit.
            </p>
          </EmptyBlock>
          </div>
        )}

        {portfolioRows.length > 0 ? (
          <div className="portfolio-export">
            <div className="portfolio-export__options">
              <label className="check">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(event) => setIncludeNotes(event.target.checked)}
                />
                <span>
                  Include my private notes in the export
                  <small>Notes never leave this device unless you export them yourself.</small>
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={includePlannedInPdf}
                  onChange={(event) => setIncludePlannedInPdf(event.target.checked)}
                />
                <span>
                  Include planned / in-progress competitions in the PDF
                  <small>
                    Off by default: the University Portfolio PDF contains only Submitted / Completed entries.
                    Markdown and CSV always export your full checklist (planned + completed).
                  </small>
                </span>
              </label>
            </div>
            <div className="button-row">
              <button
                type="button"
                className="button button--primary button--small"
                onClick={() => exportPortfolio('md')}
              >
                Export checklist (Markdown)
              </button>
              <button
                type="button"
                className="button button--secondary button--small"
                onClick={() => exportPortfolio('csv')}
              >
                Export CSV
              </button>
              <button
                type="button"
                className="button button--secondary button--small"
                disabled={!pdfEnabled}
                onClick={() => window.print()}
              >
                Download PDF (University Portfolio)
              </button>
            </div>
            {!pdfEnabled ? (
              <p className="cell-note portfolio-export__hint">
                The University Portfolio PDF is empty until you mark a competition “Submitted / Completed” — or tick
                “Include planned / in-progress competitions in the PDF” above.
              </p>
            ) : null}
          </div>
        ) : null}

        <p role="status" aria-live="polite" className={message ? 'inline-status' : 'visually-hidden'}>
          {message}
        </p>
      </section>

      <Notice tone="info" title="How to read these listings">
        <p>
          <strong>“Free entry”</strong> means the organizer charges nothing to enter — travel to in-person finals,
          printing, or a team supervisor’s time may still cost, and each card says where. Dates marked “not
          announced” are genuinely unpublished: we show last edition’s pattern rather than inventing a 2027 date.
          Fees, deadlines and eligibility change — the official site (linked on every card) is the authority, and
          your portfolio export carries the date each listing was last checked.
        </p>
      </Notice>
      {portfolioRows.length > 0 ? (
        <section className="print-sheet print-sheet--portfolio" aria-hidden="true">
          <h1>University Portfolio</h1>
          <p>
            Exported {formatDate(new Date().toISOString().slice(0, 10))} from UniScope ·{' '}
            {includeNotes ? 'Private notes included — do not share publicly.' : 'Private notes excluded (safe to share).'} ·{' '}
            {includePlannedInPdf
              ? `Includes ${pdfRows.length} ${pdfRows.length === 1 ? 'entry' : 'entries'}: completed plus planned / in progress, in that order.`
              : `Completed entries only (${pdfRows.length}) — planned entries excluded.`}
          </p>
          {pdfRows.length > 0 ? (
            <div className="print-entries">
              {pdfRows.map(({ item, competition }, index) => (
                <article className="print-entry" key={item.competitionId}>
                  <h2>
                    {index + 1}. {competition.name}
                    {item.status === 'submitted' && item.resultAward?.trim()
                      ? ` — ${item.resultAward.trim()}`
                      : ''}
                    {item.status === 'submitted' && item.yearCompleted?.trim() ? ` (${item.yearCompleted.trim()})` : ''}
                  </h2>
                  <p className="print-entry__meta">
                    <strong>{competition.organizer}</strong> · Status: {PORTFOLIO_STATUS_LABELS[item.status]} ·{' '}
                    {FORMAT_LABELS[competition.format]} · {competition.feeText}
                  </p>
                  <p>
                    Official site: <a href={competition.url}>{competition.url}</a>
                    <br />
                    Organizer deadline:{' '}
                    {competition.deadline
                      ? `${formatDate(competition.deadline)} — ${competition.deadlineText}`
                      : competition.deadlineText}
                  </p>
                  {item.status === 'submitted' ? (
                    <p>
                      Year completed: {item.yearCompleted?.trim() || 'Not recorded'} · Result / Award:{' '}
                      {item.resultAward?.trim() || 'Not recorded'}
                      <br />
                      Project / Certificate:{' '}
                      {item.projectLink?.trim() ? (
                        <a href={item.projectLink.trim()}>{item.projectLink.trim()}</a>
                      ) : (
                        'Not recorded'
                      )}
                    </p>
                  ) : null}
                  {includeNotes && item.note.trim() ? (
                    <p>
                      <strong>My notes:</strong> {item.note.trim()}
                    </p>
                  ) : null}
                </article>
              ))}
            </div>
          ) : (
            <p>
              No completed entries yet. Mark a competition “Submitted / Completed” in UniScope and it will appear
              here — or tick “Include planned / in-progress competitions in the PDF” when exporting.
            </p>
          )}
          <p className="print-foot">
            Year, result/award and project/certificate links are as recorded by the student in UniScope (saved on
            their device) — verify via the links. Deadlines and fees checked against organizer pages on 25 Dec 2026 —
            confirm on the official site before entering. “Free entry” means no organizer entry fee; travel or
            materials may still cost. National-team competitions require qualifying through your country’s local
            olympiad.
          </p>
        </section>
      ) : null}
    </div>
  );
}
