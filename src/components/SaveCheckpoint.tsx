import { useState } from 'react';
import { useCheckpoints, type CheckpointKind, type CheckpointInstitutionRef } from '../lib/checkpoints';

/**
 * Inline "save checkpoint" form: named snapshot of the current view
 * (search filters, comparison ids+options, shortlist, or a budget target).
 * Stored on-device only via useCheckpoints.
 */
export function SaveCheckpoint({
  kind,
  targetPath,
  queryString,
  institutions,
  suggestedName,
  budgetAnnualUsd = null,
}: {
  kind: CheckpointKind;
  targetPath: string;
  queryString?: string;
  institutions?: CheckpointInstitutionRef[];
  suggestedName: string;
  budgetAnnualUsd?: number | null;
}) {
  const checkpoints = useCheckpoints();
  const [name, setName] = useState(suggestedName);
  const [open, setOpen] = useState(false);
  const [savedName, setSavedName] = useState('');

  if (!open) {
    return (
      <div className="checkpoint-save">
        <button type="button" className="button button--secondary button--small" onClick={() => setOpen(true)}>
          Save checkpoint
        </button>
        {savedName ? <span className="inline-status" role="status">Saved “{savedName}” — find it under Checkpoints.</span> : null}
        {checkpoints.error ? <p className="inline-error">{checkpoints.error}</p> : null}
      </div>
    );
  }

  return (
    <form
      className="checkpoint-save checkpoint-save--open"
      onSubmit={(event) => {
        event.preventDefault();
        const created = checkpoints.save({
          name: name.trim() || suggestedName,
          kind,
          targetPath,
          queryString,
          institutions,
          budgetAnnualUsd,
        });
        if (created) {
          setSavedName(created.name);
          setOpen(false);
        }
      }}
    >
      <label htmlFor={`checkpoint-name-${kind}`}>
        Checkpoint name
        <input
          id={`checkpoint-name-${kind}`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          placeholder={suggestedName}
        />
      </label>
      <div className="button-row">
        <button type="submit" className="button button--primary button--small">
          Save snapshot
        </button>
        <button type="button" className="button button--ghost button--small" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      <p className="cell-note">Saved on this device only. It captures institutions, filters/options{budgetAnnualUsd ? ' and the budget target' : ''} — not private shortlist notes.</p>
      {checkpoints.error ? <p className="inline-error">{checkpoints.error}</p> : null}
    </form>
  );
}
