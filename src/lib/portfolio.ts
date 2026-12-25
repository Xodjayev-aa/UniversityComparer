import { useCallback, useEffect, useState } from 'react';
import { COMPETITIONS, competitionById } from '../../shared/competitions';

/**
 * Competition portfolio: planned entries (Interested / Registered /
 * Working on it) plus completed entries (Submitted / Completed, with
 * optional year, result/award and project/certificate link). Stored only
 * on this device (localStorage), like the shortlist and checkpoints —
 * never sent to the server. Exports are generated locally from this store.
 * Key: uniscope.portfolio.v1
 */
export const PORTFOLIO_STORAGE_KEY = 'uniscope.portfolio.v1';
const PORTFOLIO_EVENT = 'uniscope:portfolio';
export const MAX_PORTFOLIO_ITEMS = 50;

/** Drag-and-drop payload types (custom MIME types keep card-adds and in-portfolio reorders apart). */
export const COMPETITION_DND_TYPE = 'application/x-uniscope-competition';
export const PORTFOLIO_ITEM_DND_TYPE = 'application/x-uniscope-portfolio-item';

export type PortfolioStatus = 'interested' | 'registered' | 'working' | 'submitted';

export const PORTFOLIO_STATUS_LABELS: Record<PortfolioStatus, string> = {
  interested: 'Interested',
  registered: 'Registered',
  working: 'Working on it',
  submitted: 'Submitted / Completed',
};

/**
 * The portfolio has two university-facing sections:
 * - planned: Interested / Registered / Working on it (your season plan)
 * - completed: Submitted / Completed (your achievements — the default
 *   contents of the shareable University Portfolio PDF)
 */
export type PortfolioSection = 'planned' | 'completed';

export function portfolioSectionForStatus(status: PortfolioStatus): PortfolioSection {
  return status === 'submitted' ? 'completed' : 'planned';
}

export function isCompletedPortfolioItem(item: Pick<PortfolioItem, 'status'>): boolean {
  return item.status === 'submitted';
}

/** Split stored items into planned vs completed, preserving stored (drag) order within each section. */
export function splitPortfolioItems(items: PortfolioItem[]): {
  planned: PortfolioItem[];
  completed: PortfolioItem[];
} {
  const planned: PortfolioItem[] = [];
  const completed: PortfolioItem[] = [];
  for (const item of items) {
    (isCompletedPortfolioItem(item) ? completed : planned).push(item);
  }
  return { planned, completed };
}

/** Suggestions for the free-text Result/Award field (the student can type any result). */
export const RESULT_AWARD_SUGGESTIONS = [
  'Participant',
  'Finalist',
  'Semi-finalist',
  'Winner',
  'Gold Medal',
  'Silver Medal',
  'Bronze Medal',
  'Honorable Mention',
  'Top 10',
  'Qualified for finals',
] as const;

export interface PortfolioItem {
  competitionId: string;
  status: PortfolioStatus;
  /** Private draft note — stays on this device unless the user exports it. */
  note: string;
  addedAt: string;
  /**
   * Optional completion details, shown only once the item is marked
   * Submitted / Completed. Optional in the type so older stored items
   * (which have no such fields) remain valid.
   */
  yearCompleted?: string;
  resultAward?: string;
  /** Project or certificate link recorded by the student (http/https only when loaded). */
  projectLink?: string;
}

const VALID_STATUSES = new Set<string>(['interested', 'registered', 'working', 'submitted']);

function isPortfolioItem(value: unknown): value is PortfolioItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<PortfolioItem>;
  return Boolean(
    typeof item.competitionId === 'string' &&
      competitionById(item.competitionId) !== null &&
      typeof item.status === 'string' &&
      VALID_STATUSES.has(item.status) &&
      typeof item.addedAt === 'string' &&
      item.addedAt.trim(),
  );
}

function sanitizeYearCompleted(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return /^\d{4}$/.test(trimmed) ? trimmed : '';
}

function sanitizeShortText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function sanitizeProjectLink(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:' ? trimmed : '';
  } catch {
    return '';
  }
}

/** Parse and sanitize stored portfolio JSON. Unknown ids and malformed rows are dropped, never thrown. */
export function sanitizePortfolio(raw: string | null): PortfolioItem[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const items: PortfolioItem[] = [];
  for (const entry of parsed) {
    if (!isPortfolioItem(entry) || seen.has(entry.competitionId)) continue;
    seen.add(entry.competitionId);
    items.push({
      competitionId: entry.competitionId,
      status: entry.status,
      note: typeof entry.note === 'string' ? entry.note.slice(0, 2000) : '',
      addedAt: entry.addedAt,
      yearCompleted: sanitizeYearCompleted(entry.yearCompleted),
      resultAward: sanitizeShortText(entry.resultAward, 120),
      projectLink: sanitizeProjectLink(entry.projectLink),
    });
    if (items.length >= MAX_PORTFOLIO_ITEMS) break;
  }
  return items;
}

export function loadPortfolio(): PortfolioItem[] {
  try {
    return sanitizePortfolio(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY));
  } catch {
    return [];
  }
}

function savePortfolio(items: PortfolioItem[]): void {
  try {
    window.localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage full/blocked: the in-memory state still applies for this session.
  }
  window.dispatchEvent(new Event(PORTFOLIO_EVENT));
}

export function subscribePortfolio(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(PORTFOLIO_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(PORTFOLIO_EVENT, handler);
  };
}

export interface PortfolioState {
  items: PortfolioItem[];
  add: (competitionId: string) => void;
  remove: (competitionId: string) => void;
  update: (
    competitionId: string,
    patch: Partial<Pick<PortfolioItem, 'status' | 'note' | 'yearCompleted' | 'resultAward' | 'projectLink'>>,
  ) => void;
  reorder: (dragCompetitionId: string, targetCompetitionId: string, position: 'before' | 'after') => void;
  has: (competitionId: string) => boolean;
}

/**
 * Pure reorder used by drag-and-drop: move `dragId` to just before/after
 * `targetId`. Unknown ids and self-drops return the list unchanged.
 */
export function movePortfolioItem(
  items: PortfolioItem[],
  dragId: string,
  targetId: string,
  position: 'before' | 'after',
): PortfolioItem[] {
  if (dragId === targetId) return items;
  const from = items.findIndex((item) => item.competitionId === dragId);
  if (from < 0) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  const targetIndex = next.findIndex((item) => item.competitionId === targetId);
  if (targetIndex < 0 || !moved) return items;
  next.splice(position === 'before' ? targetIndex : targetIndex + 1, 0, moved);
  return next;
}

export function usePortfolio(): PortfolioState {
  const [items, setItems] = useState<PortfolioItem[]>(() => loadPortfolio());

  useEffect(() => subscribePortfolio(() => setItems(loadPortfolio())), []);

  const add = useCallback((competitionId: string) => {
    if (!competitionById(competitionId)) return;
    setItems((current) => {
      if (current.some((item) => item.competitionId === competitionId)) return current;
      if (current.length >= MAX_PORTFOLIO_ITEMS) return current;
      const next = [
        ...current,
        {
          competitionId,
          status: 'interested' as PortfolioStatus,
          note: '',
          addedAt: new Date().toISOString(),
          yearCompleted: '',
          resultAward: '',
          projectLink: '',
        },
      ];
      savePortfolio(next);
      return next;
    });
  }, []);

  const remove = useCallback((competitionId: string) => {
    setItems((current) => {
      const next = current.filter((item) => item.competitionId !== competitionId);
      if (next.length !== current.length) savePortfolio(next);
      return next;
    });
  }, []);

  const update = useCallback(
    (
      competitionId: string,
      patch: Partial<Pick<PortfolioItem, 'status' | 'note' | 'yearCompleted' | 'resultAward' | 'projectLink'>>,
    ) => {
      setItems((current) => {
        const next = current.map((item) => {
          if (item.competitionId !== competitionId) return item;
          return {
            ...item,
            ...patch,
            note: (patch.note ?? item.note).slice(0, 2000),
            // Cap lengths but keep raw text while typing — a half-typed link
            // or year must not be wiped by the controlled input. Stored
            // values are re-validated on load (sanitizePortfolio).
            yearCompleted: (patch.yearCompleted ?? item.yearCompleted ?? '').slice(0, 4),
            resultAward: (patch.resultAward ?? item.resultAward ?? '').slice(0, 120),
            projectLink: (patch.projectLink ?? item.projectLink ?? '').slice(0, 500),
          };
        });
        savePortfolio(next);
        return next;
      });
    },
    [],
  );

  const reorder = useCallback(
    (dragCompetitionId: string, targetCompetitionId: string, position: 'before' | 'after') => {
      setItems((current) => {
        const next = movePortfolioItem(current, dragCompetitionId, targetCompetitionId, position);
        if (next !== current) savePortfolio(next);
        return next;
      });
    },
    [],
  );

  const has = useCallback(
    (competitionId: string) => items.some((item) => item.competitionId === competitionId),
    [items],
  );

  return { items, add, remove, update, reorder, has };
}

/** All known competitions (for export builders and tests). */
export const ALL_COMPETITIONS = COMPETITIONS;
