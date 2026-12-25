import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { diffCheckpoints, useCheckpoints, type Checkpoint } from '../lib/checkpoints';
import { formatDateTime, formatNumber } from '../lib/format';
import { usePageTitle } from '../lib/hooks';
import { Badge } from '../components/Badge';
import { EmptyBlock, Notice } from '../components/States';

const KIND_LABELS: Record<Checkpoint['kind'], string> = {
  search: 'Search',
  compare: 'Comparison',
  shortlist: 'Shortlist',
  budget: 'Budget',
};

function compareTarget(a: Checkpoint, b: Checkpoint): string {
  const idsA = new Set(a.institutions.map((ref) => ref.id));
  const idsB = new Set(b.institutions.map((ref) => ref.id));
  const added = b.institutions.filter((ref) => !idsA.has(ref.id));
  const removed = a.institutions.filter((ref) => !idsB.has(ref.id));
  return [
    `“${a.name}” vs “${b.name}”: ${a.institutions.length} vs ${b.institutions.length} institutions.`,
    added.length ? `Only in “${b.name}”: ${added.map((ref) => ref.name).join(', ')}.` : '',
    removed.length ? `Only in “${a.name}”: ${removed.map((ref) => ref.name).join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function CheckpointsPage() {
  usePageTitle('Checkpoints');
  const checkpoints = useCheckpoints();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const selected = useMemo(
    () => checkpoints.items.filter((item) => compareIds.includes(item.id)),
    [checkpoints.items, compareIds],
  );
  const diff = selected.length === 2 ? diffCheckpoints(selected[0]!, selected[1]!) : null;

  const toggleCompare = (id: string) => {
    setCompareIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current.slice(-1), id],
    );
  };

  return (
    <div className="container page">
      <header className="page-head">
        <p className="eyebrow">Checkpoint × lineage</p>
        <h1>Your checkpoints</h1>
        <p className="page-sub">
          Named snapshots of a search, a comparison, your shortlist, or a budget target — saved on this device only.
          Reload one to return to that exact view, or pick two to diff their institution sets and budgets. Checkpoints
          never include private shortlist notes and are never sent to a server.
        </p>
      </header>

      {checkpoints.error ? (
        <p className="inline-error" role="alert">
          {checkpoints.error}{' '}
          <button type="button" className="button button--ghost button--small" onClick={checkpoints.clearError}>
            Dismiss
          </button>
        </p>
      ) : null}

      {checkpoints.items.length === 0 ? (
        <EmptyBlock title="No checkpoints yet">
          <p>
            Run a search or build a comparison, then use <strong>Save checkpoint</strong> to freeze that view with a
            name. You can also set a budget target from a comparison&apos;s estimated totals.
          </p>
          <div className="button-row">
            <Link className="button" to="/search">Search universities</Link>
            <Link className="button button--secondary" to="/compare">Start a comparison</Link>
          </div>
        </EmptyBlock>
      ) : (
        <>
          <Notice tone="info" title="Pick two checkpoints to compare snapshots">
            <p>Select any two below. The diff shows institutions only in one snapshot and the budget-target change.</p>
          </Notice>

          {diff && selected.length === 2 ? (
            <section className="checkpoint-diff" aria-labelledby="diff-title">
              <h2 id="diff-title">Snapshot diff</h2>
              <p>{compareTarget(selected[0]!, selected[1]!)}</p>
              <dl className="fact-dl">
                <div>
                  <dt>Kinds</dt>
                  <dd>
                    “{selected[0]!.name}” is a {KIND_LABELS[diff.kindA].toLowerCase()} checkpoint; “{selected[1]!.name}”
                    is a {KIND_LABELS[diff.kindB].toLowerCase()} checkpoint.
                  </dd>
                </div>
                <div>
                  <dt>Budget targets</dt>
                  <dd>
                    {selected[0]!.budgetAnnualUsd !== null || selected[1]!.budgetAnnualUsd !== null
                      ? `A: ${selected[0]!.budgetAnnualUsd !== null ? `USD ${formatNumber(selected[0]!.budgetAnnualUsd!)}/yr` : 'none'} · B: ${selected[1]!.budgetAnnualUsd !== null ? `USD ${formatNumber(selected[1]!.budgetAnnualUsd!)}/yr` : 'none'}` +
                        (diff.budgetDeltaUsd !== null
                          ? ` (change ${diff.budgetDeltaUsd > 0 ? '+' : ''}USD ${formatNumber(diff.budgetDeltaUsd)}/yr)`
                          : '')
                      : 'No budget targets stored on either checkpoint.'}
                  </dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>
                    A: {formatDateTime(selected[0]!.createdAt)} · B: {formatDateTime(selected[1]!.createdAt)}
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          <ul className="checkpoint-list">
            {checkpoints.items.map((item) => (
              <li key={item.id} className="checkpoint-item">
                <div className="checkpoint-item__head">
                  <div>
                    <h2>{item.name}</h2>
                    <p className="cell-note">
                      <Badge tone="outline">{KIND_LABELS[item.kind]}</Badge>{' '}
                      {item.institutions.length} institution{item.institutions.length === 1 ? '' : 's'} · saved{' '}
                      {formatDateTime(item.createdAt)}
                      {item.budgetAnnualUsd !== null ? ` · budget USD ${formatNumber(item.budgetAnnualUsd)}/yr` : ''}
                    </p>
                    {item.institutions.length > 0 ? (
                      <p className="cell-note">{item.institutions.map((ref) => ref.name).join(' · ')}</p>
                    ) : null}
                    {item.notes ? <p className="checkpoint-notes">“{item.notes}”</p> : null}
                  </div>
                  <label className="check checkpoint-compare-check">
                    <input
                      type="checkbox"
                      checked={compareIds.includes(item.id)}
                      onChange={() => toggleCompare(item.id)}
                      aria-label={`Select ${item.name} for snapshot comparison`}
                    />
                    <span>Compare</span>
                  </label>
                </div>

                {editingId === item.id ? (
                  <form
                    className="checkpoint-edit"
                    onSubmit={(event) => {
                      event.preventDefault();
                      checkpoints.update(item.id, { name: editName, notes: editNotes });
                      setEditingId(null);
                    }}
                  >
                    <label>
                      Name
                      <input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={80} />
                    </label>
                    <label>
                      Notes (device only)
                      <textarea value={editNotes} onChange={(event) => setEditNotes(event.target.value)} rows={2} maxLength={2000} />
                    </label>
                    <div className="button-row">
                      <button type="submit" className="button button--primary button--small">Save changes</button>
                      <button type="button" className="button button--ghost button--small" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}

                <div className="button-row">
                  <Link className="button button--primary button--small" to={item.targetPath}>
                    Load checkpoint
                  </Link>
                  <button
                    type="button"
                    className="button button--secondary button--small"
                    onClick={() => {
                      setEditingId(item.id);
                      setEditName(item.name);
                      setEditNotes(item.notes);
                    }}
                  >
                    Rename / notes
                  </button>
                  <button
                    type="button"
                    className="button button--ghost button--small"
                    aria-label={`Delete checkpoint ${item.name}`}
                    onClick={() => checkpoints.remove(item.id)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
