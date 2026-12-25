import { useCallback, useEffect, useState } from 'react';
import { StorageError } from './storage';

/**
 * Checkpoints: named, reloadable snapshots of search/compare state plus
 * optional budget targets and private notes. Stored only on this device
 * (localStorage), like the shortlist — never sent to the server, so share
 * links and exports never include them.
 */
export const CHECKPOINTS_STORAGE_KEY = 'uniscope.checkpoints.v1';
const CHECKPOINTS_EVENT = 'uniscope:checkpoints';
export const MAX_CHECKPOINTS = 100;

export type CheckpointKind = 'search' | 'compare' | 'shortlist' | 'budget';

export interface CheckpointInstitutionRef {
  id: string;
  name: string;
}

export interface Checkpoint {
  id: string;
  name: string;
  kind: CheckpointKind;
  createdAt: string;
  updatedAt: string;
  /** Full query string (no leading '?') that reproduces the view. */
  queryString: string;
  /** Where "Load" navigates, e.g. /search?q=... or /compare?ids=... */
  targetPath: string;
  institutions: CheckpointInstitutionRef[];
  notes: string;
  /** Optional annual budget target in USD for cost comparisons. */
  budgetAnnualUsd: number | null;
  currencyMode: string;
  periodMode: string;
}

export interface CreateCheckpointInput {
  name: string;
  kind: CheckpointKind;
  queryString?: string;
  targetPath: string;
  institutions?: CheckpointInstitutionRef[];
  notes?: string;
  budgetAnnualUsd?: number | null;
  currencyMode?: string;
  periodMode?: string;
}

function isCheckpoint(value: unknown): value is Checkpoint {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Checkpoint>;
  return Boolean(
    typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      item.name.trim() &&
      typeof item.targetPath === 'string' &&
      item.targetPath.startsWith('/') &&
      typeof item.createdAt === 'string',
  );
}

function normalize(item: Checkpoint): Checkpoint {
  return {
    ...item,
    kind: ['search', 'compare', 'shortlist', 'budget'].includes(item.kind) ? item.kind : 'search',
    queryString: typeof item.queryString === 'string' ? item.queryString : '',
    institutions: Array.isArray(item.institutions)
      ? item.institutions
          .filter((ref) => ref && typeof ref.id === 'string' && typeof ref.name === 'string')
          .slice(0, 12)
      : [],
    notes: typeof item.notes === 'string' ? item.notes.slice(0, 2000) : '',
    budgetAnnualUsd:
      typeof item.budgetAnnualUsd === 'number' && Number.isFinite(item.budgetAnnualUsd) && item.budgetAnnualUsd > 0
        ? item.budgetAnnualUsd
        : null,
    currencyMode: typeof item.currencyMode === 'string' ? item.currencyMode : 'local',
    periodMode: typeof item.periodMode === 'string' ? item.periodMode : 'annual',
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : item.createdAt,
  };
}

export function loadCheckpoints(): Checkpoint[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHECKPOINTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCheckpoint).map(normalize).slice(0, MAX_CHECKPOINTS);
  } catch {
    return [];
  }
}

function persist(items: Checkpoint[]): void {
  try {
    window.localStorage.setItem(CHECKPOINTS_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_CHECKPOINTS)));
  } catch {
    throw new StorageError(
      'Your browser could not save this checkpoint. Private browsing or a full storage quota can block local saves.',
    );
  }
  window.dispatchEvent(new Event(CHECKPOINTS_EVENT));
}

export function createCheckpoint(input: CreateCheckpointInput): Checkpoint {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new StorageError('Give the checkpoint a name first.');
  if (!input.targetPath.startsWith('/')) throw new StorageError('Checkpoint target is invalid.');
  const now = new Date().toISOString();
  const checkpoint: Checkpoint = normalize({
    id: `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    kind: input.kind,
    createdAt: now,
    updatedAt: now,
    queryString: input.queryString ?? '',
    targetPath: input.targetPath,
    institutions: input.institutions ?? [],
    notes: input.notes ?? '',
    budgetAnnualUsd: input.budgetAnnualUsd ?? null,
    currencyMode: input.currencyMode ?? 'local',
    periodMode: input.periodMode ?? 'annual',
  });
  persist([checkpoint, ...loadCheckpoints()]);
  return checkpoint;
}

export function updateCheckpoint(id: string, patch: Partial<Pick<Checkpoint, 'name' | 'notes' | 'budgetAnnualUsd'>>): void {
  const items = loadCheckpoints().map((item) =>
    item.id === id
      ? normalize({
          ...item,
          ...patch,
          name: patch.name !== undefined ? patch.name.trim().slice(0, 80) || item.name : item.name,
          notes: patch.notes !== undefined ? patch.notes.slice(0, 2000) : item.notes,
          updatedAt: new Date().toISOString(),
        })
      : item,
  );
  persist(items);
}

export function deleteCheckpoint(id: string): void {
  persist(loadCheckpoints().filter((item) => item.id !== id));
}

export function subscribeCheckpoints(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(CHECKPOINTS_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(CHECKPOINTS_EVENT, handler);
  };
}

export interface CheckpointDiff {
  onlyInA: CheckpointInstitutionRef[];
  onlyInB: CheckpointInstitutionRef[];
  budgetDeltaUsd: number | null;
  kindA: CheckpointKind;
  kindB: CheckpointKind;
}

/** Structural diff between two checkpoints (ids, not order-sensitive). */
export function diffCheckpoints(a: Checkpoint, b: Checkpoint): CheckpointDiff {
  const byIdA = new Map(a.institutions.map((ref) => [ref.id, ref]));
  const byIdB = new Map(b.institutions.map((ref) => [ref.id, ref]));
  return {
    onlyInA: a.institutions.filter((ref) => !byIdB.has(ref.id)),
    onlyInB: b.institutions.filter((ref) => !byIdA.has(ref.id)),
    budgetDeltaUsd:
      a.budgetAnnualUsd !== null && b.budgetAnnualUsd !== null ? b.budgetAnnualUsd - a.budgetAnnualUsd : null,
    kindA: a.kind,
    kindB: b.kind,
  };
}

export interface CheckpointsState {
  items: Checkpoint[];
  error: string | null;
  clearError: () => void;
  save: (input: CreateCheckpointInput) => Checkpoint | null;
  update: (id: string, patch: Partial<Pick<Checkpoint, 'name' | 'notes' | 'budgetAnnualUsd'>>) => void;
  remove: (id: string) => void;
}

export function useCheckpoints(): CheckpointsState {
  const [items, setItems] = useState<Checkpoint[]>(() => loadCheckpoints());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setItems(loadCheckpoints());
    const unsubscribe = subscribeCheckpoints(refresh);
    refresh();
    return unsubscribe;
  }, []);

  const run = useCallback((action: () => void) => {
    try {
      action();
      setItems(loadCheckpoints());
      setError(null);
    } catch (reason) {
      setError(reason instanceof StorageError ? reason.message : 'Checkpoints could not be saved in this browser.');
    }
  }, []);

  return {
    items,
    error,
    clearError: () => setError(null),
    save: (input) => {
      let created: Checkpoint | null = null;
      try {
        created = createCheckpoint(input);
        setItems(loadCheckpoints());
        setError(null);
      } catch (reason) {
        setError(reason instanceof StorageError ? reason.message : 'Checkpoint could not be saved.');
      }
      return created;
    },
    update: (id, patch) => run(() => updateCheckpoint(id, patch)),
    remove: (id) => run(() => deleteCheckpoint(id)),
  };
}
