import { Link } from 'react-router-dom';
import type { Institution } from '../../shared/types';
import { formatDate } from '../lib/format';
import { costBasisInfo } from '../lib/costs';
import { Badge } from './Badge';
import { Missing } from './States';
import { SectionErrorBoundary } from '../ErrorBoundary';

function basisLabel(basis: string | null | undefined): string {
  return basis === 'registry-reported' ? 'Registry-reported' : basis === 'name-grouping' ? 'Name grouping (inferred)' : 'Not reported';
}

export function LineageSection({ institution }: { institution: Institution }) {
  const lineage = institution.lineage ?? null;
  const living = institution.livingCosts ?? null;
  const latestSourceRead = institution.sources.reduce<string | null>(
    (latest, source) => (!latest || source.retrievedAt > latest ? source.retrievedAt : latest),
    null,
  );

  return (
    <SectionErrorBoundary title="Lineage could not be displayed">
      <section id="lineage" className="profile-section" aria-labelledby="lineage-title">
        <h2 id="lineage-title">Lineage: system, branches &amp; data provenance</h2>
        <p className="section-sub">
          Where this institution sits organisationally — and where every number on this page came from. Registry-reported
          relationships are labeled as reported; name-based system groupings are labeled as inferred, never as verified
          legal parents.
        </p>

        <dl className="fact-dl">
          <div>
            <dt>Parent organisation</dt>
            <dd>
              {lineage?.parent ? (
                <>
                  {lineage.parent.institutionId ? (
                    <Link to={`/university/${lineage.parent.institutionId}`}>{lineage.parent.name}</Link>
                  ) : (
                    lineage.parent.name
                  )}{' '}
                  <Badge tone={lineage.systemBasis === 'registry-reported' ? 'positive' : 'muted'}>
                    {basisLabel(lineage.systemBasis)}
                  </Badge>
                </>
              ) : (
                <Missing>No parent reported for this record</Missing>
              )}
            </dd>
          </div>
          <div>
            <dt>University system</dt>
            <dd>
              {lineage?.systemName ? (
                <>
                  {lineage.systemName}{' '}
                  <span className="cell-note">({basisLabel(lineage.systemBasis).toLowerCase()})</span>
                </>
              ) : (
                <Missing>Not in a detected system</Missing>
              )}
            </dd>
          </div>
          <div>
            <dt>Classification</dt>
            <dd>
              {lineage
                ? lineage.classification === 'campus'
                  ? 'Campus / branch institution'
                  : lineage.classification === 'affiliated'
                    ? 'Affiliated institution (sub-unit in registry hierarchy)'
                    : 'Main institution record'
                : 'Main institution record'}
            </dd>
          </div>
          <div>
            <dt>Registry identifiers</dt>
            <dd>
              {institution.rorId ? (
                <a href={institution.rorId} target="_blank" rel="noopener noreferrer">
                  ROR record
                </a>
              ) : (
                <Missing>No ROR id in this build</Missing>
              )}
              {institution.domains.length > 0 ? <span className="cell-note"> · domains: {institution.domains.join(', ')}</span> : null}
            </dd>
          </div>
        </dl>

        {lineage && lineage.branches.length > 0 ? (
          <div className="lineage-branches">
            <h3>Branches, campuses &amp; system siblings ({lineage.branches.length})</h3>
            <ul className="link-list">
              {lineage.branches.slice(0, 24).map((branch) => (
                <li key={`${branch.institutionId ?? branch.name}-${branch.name}`}>
                  {branch.institutionId ? (
                    <Link to={`/university/${branch.institutionId}`}>{branch.name}</Link>
                  ) : (
                    branch.name
                  )}
                  {branch.rorId ? (
                    <>
                      {' · '}
                      <a href={branch.rorId} target="_blank" rel="noopener noreferrer">
                        ROR
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="cell-note">
              {lineage.parent
                ? 'Children/siblings from registry-reported parent links in this dataset.'
                : 'Grouped by the shared system name pattern — this is a name grouping, not a verified parent organisation.'}
            </p>
          </div>
        ) : null}

        {lineage && lineage.affiliated.length > 0 ? (
          <div className="lineage-branches">
            <h3>Affiliated bodies ({lineage.affiliated.length})</h3>
            <ul className="link-list">
              {lineage.affiliated.slice(0, 20).map((body) => (
                <li key={`${body.openAlexId ?? body.name}-${body.name}`}>{body.name}</li>
              ))}
            </ul>
            <p className="cell-note">Associated institutions as reported by the source registry.</p>
          </div>
        ) : null}

        {institution.campuses.length > 0 ? (
          <div className="lineage-branches">
            <h3>Listed campuses ({institution.campuses.length})</h3>
            <ul className="link-list">
              {institution.campuses.map((campus) => (
                <li key={campus.id}>
                  {campus.name}
                  {campus.city ? <span className="cell-note"> — {campus.city}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="data-lineage">
          <h3>Data lineage for this profile</h3>
          <ul className="check-list">
            <li>
              Directory sources: {institution.sources.length} source link{institution.sources.length === 1 ? '' : 's'}
              {latestSourceRead ? `; most recent read ${formatDate(latestSourceRead)}` : ''}.
            </li>
            <li>
              Living costs:{' '}
              {living
                ? `${costBasisInfo(living.basis).label} (${living.methodology}, ${formatDate(living.modeledAt)})`
                : 'modeled fallback (see living-costs section)'}
              .
            </li>
            <li>
              Listing basis: {institution.listing.basisNote}
            </li>
            <li>
              Verification level:{' '}
              {institution.verification.level === 'source-checked'
                ? `source-checked (${institution.verification.checkedFacts} sourced facts)`
                : 'directory-only — no official page read for programme/fee facts'}
              .
            </li>
          </ul>
        </div>
      </section>
    </SectionErrorBoundary>
  );
}
