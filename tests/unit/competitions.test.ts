import { describe, expect, it } from 'vitest';
import {
  COMPETITIONS,
  COMPETITION_SUBJECTS,
  EMPTY_COMPETITION_FILTERS,
  competitionById,
  competitionTiming,
  filterCompetitions,
  type CompetitionFilterValues,
} from '../../shared/competitions';
import {
  isCompletedPortfolioItem,
  movePortfolioItem,
  portfolioSectionForStatus,
  sanitizePortfolio,
  splitPortfolioItems,
  type PortfolioItem,
  type PortfolioStatus,
} from '../../src/lib/portfolio';
import { buildPortfolioCsv, buildPortfolioMarkdown } from '../../src/lib/export';

const TODAY = new Date('2026-12-25T12:00:00Z');

describe('competition seed data', () => {
  it('lists at least 15 competitions with unique ids and official https URLs', () => {
    expect(COMPETITIONS.length).toBeGreaterThanOrEqual(15);
    const ids = COMPETITIONS.map((competition) => competition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const competition of COMPETITIONS) {
      expect(competition.url.startsWith('https://')).toBe(true);
      expect(competition.name.trim()).not.toBe('');
      expect(competition.organizer.trim()).not.toBe('');
      expect(competition.blurb.trim()).not.toBe('');
      expect(['official-source-checked', 'reported']).toContain(competition.basis);
      expect(competition.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('uses only declared subjects and valid ISO deadlines (or none)', () => {
    const subjectIds = new Set(COMPETITION_SUBJECTS.map((subject) => subject.id));
    for (const competition of COMPETITIONS) {
      for (const subject of competition.subjects) expect(subjectIds.has(subject)).toBe(true);
      if (competition.deadline !== null) {
        expect(competition.deadline).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(Number.isFinite(Date.parse(`${competition.deadline}T00:00:00Z`))).toBe(true);
      }
      if (competition.opensAt !== null) expect(competition.opensAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('is mostly free but keeps at least one honest paid example', () => {
    const free = COMPETITIONS.filter((competition) => competition.feeKind === 'free');
    const paid = COMPETITIONS.filter((competition) => competition.feeKind === 'paid');
    expect(free.length).toBeGreaterThanOrEqual(15);
    expect(paid.length).toBeGreaterThanOrEqual(1);
    expect(paid[0]!.id).toBe('math-kangaroo-usa');
  });

  it('includes the eight competitions requested for the seed', () => {
    for (const id of [
      'purple-comet-math-meet',
      'blue-ocean-student-entrepreneur',
      'breakthrough-junior-challenge',
      'nasa-space-apps-challenge',
      'foyle-young-poets',
      'ioai',
      'opho',
      'physics-cup',
    ]) {
      expect(competitionById(id), id).not.toBeNull();
    }
  });
});

describe('competitionTiming', () => {
  it('reports a future-window competition as upcoming before it opens', () => {
    const purpleComet = competitionById('purple-comet-math-meet')!;
    expect(competitionTiming(purpleComet, TODAY).status).toBe('upcoming');
    expect(competitionTiming(purpleComet, new Date('2027-02-01T00:00:00Z')).status).toBe('open');
  });

  it('reports open, closing-soon and closed around a published deadline', () => {
    const blueOcean = competitionById('blue-ocean-student-entrepreneur')!;
    expect(competitionTiming(blueOcean, TODAY)).toMatchObject({ status: 'open', daysLeft: 58 });
    expect(competitionTiming(blueOcean, new Date('2027-01-25T00:00:00Z'))).toMatchObject({
      status: 'closing-soon',
      daysLeft: 27,
    });
    expect(competitionTiming(blueOcean, new Date('2027-02-22T00:00:00Z')).status).toBe('closed');
  });

  it('never guesses a status when no date is published', () => {
    const breakthrough = competitionById('breakthrough-junior-challenge')!;
    expect(competitionTiming(breakthrough, TODAY)).toEqual({ status: 'tbd', daysLeft: null });
  });
});

function filters(patch: Partial<CompetitionFilterValues>): CompetitionFilterValues {
  return { ...EMPTY_COMPETITION_FILTERS, ...patch };
}

describe('filterCompetitions', () => {
  it('filters by fee, subject and audience', () => {
    const freeOnly = filterCompetitions(COMPETITIONS, filters({ fee: 'free' }), TODAY);
    expect(freeOnly.some((competition) => competition.id === 'math-kangaroo-usa')).toBe(false);

    const physics = filterCompetitions(COMPETITIONS, filters({ subject: 'physics' }), TODAY).map((c) => c.id);
    expect(physics).toContain('opho');
    expect(physics).toContain('physics-cup');

    const undergrad = filterCompetitions(COMPETITIONS, filters({ audience: 'undergrad' }), TODAY).map((c) => c.id);
    expect(undergrad).toContain('putnam');
  });

  it('searches names and blurbs case-insensitively', () => {
    const poets = filterCompetitions(COMPETITIONS, filters({ query: 'POETRY' }), TODAY).map((c) => c.id);
    expect(poets).toContain('foyle-young-poets');
  });

  it('sorts by deadline with unannounced dates last', () => {
    const sorted = filterCompetitions(COMPETITIONS, filters({}), TODAY);
    const withDeadline = sorted.filter((competition) => competition.deadline !== null);
    const withoutDeadline = sorted.filter((competition) => competition.deadline === null);
    expect(sorted.slice(0, withDeadline.length)).toEqual(withDeadline);
    expect(sorted.slice(withDeadline.length)).toEqual(withoutDeadline);
    const deadlines = withDeadline.map((competition) => competition.deadline!);
    expect([...deadlines].sort()).toEqual(deadlines);
    expect(withDeadline[0]!.id).toBe('math-kangaroo-usa'); // 1 Feb 2027 late-registration close is earliest
  });
});

describe('portfolio storage sanitation', () => {
  it('drops unknown competitions, duplicates and malformed rows', () => {
    const raw = JSON.stringify([
      { competitionId: 'blue-ocean-student-entrepreneur', status: 'registered', note: 'script draft', addedAt: '2026-12-25' },
      { competitionId: 'blue-ocean-student-entrepreneur', status: 'working', note: 'dup', addedAt: '2026-12-25' },
      { competitionId: 'no-such-competition', status: 'interested', note: '', addedAt: '2026-12-25' },
      { competitionId: 'usaco', status: 'bogus', note: '', addedAt: '2026-12-25' },
      'not-an-object',
    ]);
    const items = sanitizePortfolio(raw);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ competitionId: 'blue-ocean-student-entrepreneur', status: 'registered' });
  });

  it('tolerates missing or broken storage values', () => {
    expect(sanitizePortfolio(null)).toEqual([]);
    expect(sanitizePortfolio('{broken json')).toEqual([]);
    expect(sanitizePortfolio('{"not":"an array"}')).toEqual([]);
  });

  it('keeps valid completion details and defaults missing ones for older stored items', () => {
    const raw = JSON.stringify([
      {
        competitionId: 'blue-ocean-student-entrepreneur',
        status: 'submitted',
        note: '',
        addedAt: '2026-12-25',
        yearCompleted: '2026',
        resultAward: 'Finalist',
        projectLink: 'https://example.com/certificate.pdf',
      },
      // Older stored shape: no completion fields at all.
      { competitionId: 'usaco', status: 'interested', note: '', addedAt: '2026-12-25' },
    ]);
    const items = sanitizePortfolio(raw);
    expect(items[0]).toMatchObject({
      yearCompleted: '2026',
      resultAward: 'Finalist',
      projectLink: 'https://example.com/certificate.pdf',
    });
    expect(items[1]).toMatchObject({ yearCompleted: '', resultAward: '', projectLink: '' });
  });

  it('drops malformed completion details instead of persisting junk', () => {
    const raw = JSON.stringify([
      {
        competitionId: 'usaco',
        status: 'submitted',
        note: '',
        addedAt: '2026-12-25',
        yearCompleted: '26',
        resultAward: 42,
        projectLink: 'javascript:alert(1)',
      },
    ]);
    const [item] = sanitizePortfolio(raw);
    expect(item).toMatchObject({ yearCompleted: '', resultAward: '', projectLink: '' });
  });
});

describe('planned vs completed portfolio sections', () => {
  const make = (competitionId: string, status: PortfolioStatus): PortfolioItem => ({
    competitionId,
    status,
    note: '',
    addedAt: '2026-12-25',
  });

  it('maps statuses to Planned / In progress vs Completed (Portfolio)', () => {
    expect(portfolioSectionForStatus('interested')).toBe('planned');
    expect(portfolioSectionForStatus('registered')).toBe('planned');
    expect(portfolioSectionForStatus('working')).toBe('planned');
    expect(portfolioSectionForStatus('submitted')).toBe('completed');
    expect(isCompletedPortfolioItem(make('a', 'working'))).toBe(false);
    expect(isCompletedPortfolioItem(make('a', 'submitted'))).toBe(true);
  });

  it('splits items while preserving stored order within each section', () => {
    const items = [
      make('a', 'interested'),
      make('b', 'submitted'),
      make('c', 'working'),
      make('d', 'submitted'),
      make('e', 'registered'),
    ];
    const { planned, completed } = splitPortfolioItems(items);
    expect(planned.map((i) => i.competitionId)).toEqual(['a', 'c', 'e']);
    expect(completed.map((i) => i.competitionId)).toEqual(['b', 'd']);
  });
});

describe('portfolio exports', () => {
  const item: PortfolioItem = {
    competitionId: 'blue-ocean-student-entrepreneur',
    status: 'working',
    note: 'Secret draft idea',
    addedAt: '2026-12-25T00:00:00.000Z',
  };
  const row = { competition: competitionById(item.competitionId)!, item };

  it('markdown checklist carries the official link, deadline and status', () => {
    const markdown = buildPortfolioMarkdown([row]);
    expect(markdown).toContain('Blue Ocean Student Entrepreneur Competition');
    expect(markdown).toContain('https://blueoceancompetition.org/');
    expect(markdown).toContain('Working on it');
    expect(markdown).toContain('21 Feb 2027');
  });

  it('keeps private notes out unless explicitly included', () => {
    expect(buildPortfolioMarkdown([row])).not.toContain('Secret draft idea');
    expect(buildPortfolioMarkdown([row], true)).toContain('Secret draft idea');
    expect(buildPortfolioCsv([row])).not.toContain('Secret draft idea');
    expect(buildPortfolioCsv([row], true)).toContain('Secret draft idea');
  });

  it('csv has a stable header row', () => {
    const csv = buildPortfolioCsv([row], true);
    expect(csv.split('\n')[0]).toContain('Official site');
    expect(csv.split('\n')[0]).toContain('Private note');
  });

  it('carries year, result and certificate link for submitted entries in markdown and csv', () => {
    const submittedItem: PortfolioItem = {
      competitionId: 'blue-ocean-student-entrepreneur',
      status: 'submitted',
      note: 'Secret draft idea',
      addedAt: '2026-12-25T00:00:00.000Z',
      yearCompleted: '2026',
      resultAward: 'Finalist',
      projectLink: 'https://example.com/certificate.pdf',
    };
    const submittedRow = { competition: competitionById(submittedItem.competitionId)!, item: submittedItem };

    const markdown = buildPortfolioMarkdown([submittedRow]);
    expect(markdown).toContain('Submitted / Completed');
    expect(markdown).toContain('Year completed: 2026');
    expect(markdown).toContain('Result / Award: Finalist');
    expect(markdown).toContain('Project / Certificate: https://example.com/certificate.pdf');

    const csv = buildPortfolioCsv([submittedRow]);
    expect(csv.split('\n')[0]).toContain('Year completed');
    expect(csv.split('\n')[0]).toContain('Result / Award');
    expect(csv.split('\n')[0]).toContain('Project / Certificate link');
    expect(csv).toContain('2026');
    expect(csv).toContain('Finalist');
    expect(csv).toContain('https://example.com/certificate.pdf');
  });

  it('does not surface completion details for planned entries', () => {
    const plannedItem: PortfolioItem = {
      ...item,
      yearCompleted: '2026',
      resultAward: 'Gold Medal',
      projectLink: 'https://example.com/certificate.pdf',
    };
    const plannedRow = { competition: competitionById(item.competitionId)!, item: plannedItem };
    expect(buildPortfolioMarkdown([plannedRow])).not.toContain('Gold Medal');
    expect(buildPortfolioCsv([plannedRow])).not.toContain('Gold Medal');
  });
});

describe('movePortfolioItem (drag reorder logic)', () => {
  const items: PortfolioItem[] = ['a', 'b', 'c'].map((id) => ({
    competitionId: id,
    status: 'interested',
    note: '',
    addedAt: '2026-12-25',
  }));
  const ids = (list: PortfolioItem[]) => list.map((item) => item.competitionId);

  it('moves an item before a target', () => {
    expect(ids(movePortfolioItem(items, 'c', 'a', 'before'))).toEqual(['c', 'a', 'b']);
  });

  it('moves an item after a target', () => {
    expect(ids(movePortfolioItem(items, 'a', 'c', 'after'))).toEqual(['b', 'c', 'a']);
  });

  it('is a no-op for self-drops and unknown ids', () => {
    expect(movePortfolioItem(items, 'a', 'a', 'after')).toBe(items);
    expect(movePortfolioItem(items, 'missing', 'a', 'after')).toBe(items);
    expect(movePortfolioItem(items, 'a', 'missing', 'before')).toBe(items);
  });

  it('does not mutate the original list', () => {
    movePortfolioItem(items, 'c', 'a', 'before');
    expect(ids(items)).toEqual(['a', 'b', 'c']);
  });
});
