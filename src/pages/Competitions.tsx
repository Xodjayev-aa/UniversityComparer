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
  usePortfolio,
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
    event.preventDefault();
    event.stopPropagation();
    const dragId = transferGet(event, PORTFOLIO_ITEM_DND_TYPE) || dragItemId;
    if (dragId && dragId !== targetId) {
      portfolio.reorder(dragId, targetId, insertTarget?.position ?? 'after');
    }
    setDragItemId(null);
    setInsertTarget(null);
  };

  const clearItemDrag = () => {
    setDragItemId(null);
    setInsertTarget(null);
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
          or PDF) to save or share a copy. Nothing is uploaded. National-team competitions (like IMO, IOI and IOAI)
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
            Your plan for the season ahead: track each competition from “Interested” to “Submitted”, keep draft notes
            (private, on this device), and export a checklist you can stick on your wall.
          </p>
        </div>

        {portfolio.items.length > 0 ? (
          <p className="cell-note" role="status">
            {statusCounts.registered + statusCounts.working + statusCounts.submitted > 0 ? (
              <>
                {statusCounts.interested > 0 ? `${statusCounts.interested} interested · ` : ''}
                {statusCounts.registered > 0 ? `${statusCounts.registered} registered · ` : ''}
                {statusCounts.working > 0 ? `${statusCounts.working} in progress · ` : ''}
                {statusCounts.submitted > 0 ? `${statusCounts.submitted} submitted` : ''}
              </>
            ) : (
              'Nothing registered yet — pick a competition above and mark it once you enter.'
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
              Drag a competition card here to add it — or use “+ Add to my portfolio” on any card. Drag an item here
              to reorder it.
            </p>
          <ul className="portfolio-list">
            {portfolioRows.map(({ item, competition }) => {
              const timing = competitionTiming(competition, today);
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
            })}
          </ul>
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
                onClick={() => window.print()}
              >
                Download PDF (shareable)
              </button>
            </div>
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
        <section className="print-sheet" aria-hidden="true">
          <h1>My Competitions Portfolio</h1>
          <p>
            Exported {formatDate(new Date().toISOString().slice(0, 10))} from UniScope ·{' '}
            {includeNotes ? 'Private notes included — do not share publicly.' : 'Private notes excluded (safe to share).'} ·
            In your chosen order.
          </p>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Competition</th>
                <th>Status</th>
                <th>Deadline</th>
                <th>Format</th>
                <th>Fee</th>
                {includeNotes ? <th>My notes</th> : null}
              </tr>
            </thead>
            <tbody>
              {portfolioRows.map(({ item, competition }, index) => (
                <tr key={item.competitionId}>
                  <td>{index + 1}</td>
                  <td>
                    <strong>{competition.name}</strong>
                    <br />
                    {competition.organizer}
                    <br />
                    <a href={competition.url}>{competition.url}</a>
                  </td>
                  <td>{PORTFOLIO_STATUS_LABELS[item.status]}</td>
                  <td>
                    {competition.deadline
                      ? `${formatDate(competition.deadline)} — ${competition.deadlineText}`
                      : competition.deadlineText}
                  </td>
                  <td>{FORMAT_LABELS[competition.format]}</td>
                  <td>{competition.feeText}</td>
                  {includeNotes ? <td>{item.note.trim() || '—'}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="print-foot">
            Deadlines and fees checked against organizer pages on 25 Dec 2026 — confirm on the official site before
            entering. “Free entry” means no organizer entry fee; travel or materials may still cost. National-team
            competitions require qualifying through your country’s local olympiad.
          </p>
        </section>
      ) : null}
    </div>
  );
}
