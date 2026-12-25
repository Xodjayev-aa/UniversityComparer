import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MAJOR_INTERESTS,
  WORK_STYLES,
  competitionsForMajor,
  explainMajorMatch,
  interestLabel,
  matchMajors,
  workStyleLabel,
  type MajorAnswers,
  type MajorMatch,
} from '../../shared/majors';
import { SUBJECTS, subjectLabel } from '../../shared/taxonomy';
import { competitionTiming } from '../../shared/competitions';
import { usePageTitle } from '../lib/hooks';
import { formatDate } from '../lib/format';
import { usePortfolio } from '../lib/portfolio';
import { buildMajorsMarkdown, downloadText, exportFilename } from '../lib/export';
import { Badge } from '../components/Badge';
import { Notice } from '../components/States';

const SUBJECT_OPTIONS = SUBJECTS.filter((subject) => subject.id !== 'other');

const TIER_LABELS: Record<MajorMatch['tier'], string> = {
  best: 'Best match',
  strong: 'Strong match',
  'worth-a-look': 'Worth a look',
};

function toggleInList(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

export function MajorsPage() {
  usePageTitle('Find my major');
  const portfolio = usePortfolio();
  const today = useMemo(() => new Date(), []);

  const [interests, setInterests] = useState<string[]>([]);
  const [style, setStyle] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [results, setResults] = useState<{ answers: MajorAnswers; matches: MajorMatch[] } | null>(null);
  const [message, setMessage] = useState('');

  const canSubmit = interests.length > 0 || style !== null;
  const hasAnswers = interests.length > 0 || style !== null || subjects.length > 0;

  const submit = () => {
    const answers: MajorAnswers = { interests, style, subjects };
    setResults({ answers, matches: matchMajors(answers) });
    setMessage('');
  };

  const reset = () => {
    setInterests([]);
    setStyle(null);
    setSubjects([]);
    setResults(null);
    setMessage('');
  };

  const saveMarkdown = () => {
    if (!results) return;
    downloadText(
      exportFilename('uniscope-find-my-major', 'md'),
      buildMajorsMarkdown(results.matches, results.answers),
      'text/markdown',
    );
    setMessage('Saved to this device as a Markdown file.');
  };

  return (
    <div className="container page">
      <div className="page-head">
        <p className="eyebrow">Find my major</p>
        <h1>Not sure what to study? Start with what you enjoy.</h1>
        <p className="page-sub">
          Pick the interests that sound like you, how you like to work, and (optionally) your favorite subjects. We’ll
          match you to a few majors in seconds — no account, nothing leaves this device, and every result comes with
          beginner projects to try and free competitions you can actually enter.
        </p>
      </div>

      <form className="majors-form" onSubmit={(event) => event.preventDefault()} aria-label="Major matching questionnaire">
        <fieldset className="majors-group">
          <legend>
            <strong>1. Interests &amp; hobbies</strong>
            <span className="cell-note"> — pick as many as sound like you</span>
          </legend>
          <div className="chip-row" role="group" aria-label="Interests and hobbies">
            {MAJOR_INTERESTS.map((interest) => {
              const active = interests.includes(interest.id);
              return (
                <button
                  key={interest.id}
                  type="button"
                  className={active ? 'chip chip--active' : 'chip'}
                  aria-pressed={active}
                  onClick={() => setInterests((current) => toggleInList(current, interest.id))}
                >
                  {interest.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="majors-group">
          <legend>
            <strong>2. Preferred work style</strong>
            <span className="cell-note"> — pick one (tap again to clear)</span>
          </legend>
          <div className="chip-row" role="group" aria-label="Preferred work style">
            {WORK_STYLES.map((option) => {
              const active = style === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={active ? 'chip chip--active' : 'chip'}
                  aria-pressed={active}
                  onClick={() => setStyle((current) => (current === option.id ? null : option.id))}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="majors-group">
          <legend>
            <strong>3. Favorite school subjects</strong>
            <span className="cell-note"> — optional</span>
          </legend>
          <div className="chip-row" role="group" aria-label="Favorite school subjects">
            {SUBJECT_OPTIONS.map((subject) => {
              const active = subjects.includes(subject.id);
              return (
                <button
                  key={subject.id}
                  type="button"
                  className={active ? 'chip chip--active' : 'chip'}
                  aria-pressed={active}
                  onClick={() => setSubjects((current) => toggleInList(current, subject.id))}
                >
                  {subject.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="majors-actions">
          <button type="button" className="button button--primary" disabled={!canSubmit} onClick={submit}>
            Show my matches
          </button>
          {hasAnswers ? (
            <button type="button" className="button button--ghost" onClick={reset}>
              Reset &amp; try again
            </button>
          ) : null}
          {!canSubmit ? (
            <span className="cell-note">Pick at least one interest (or a work style) to see your matches.</span>
          ) : null}
        </div>
      </form>

      {results && results.matches.length > 0 ? (
        <section className="majors-results" aria-labelledby="majors-results-title">
          <div className="section-head section-head--row">
            <div>
              <p className="eyebrow">Your matches</p>
              <h2 id="majors-results-title">Majors worth exploring</h2>
              <p className="section-sub">
                Based on{' '}
                {results.answers.interests.length > 0
                  ? results.answers.interests.map(interestLabel).join(', ')
                  : 'your work style'}
                {results.answers.style ? ` and a “${workStyleLabel(results.answers.style).toLowerCase()}” work style` : ''}
                . A match is a starting point — the projects below tell you more than the label does.
              </p>
            </div>
            <div className="button-row">
              <button type="button" className="button button--secondary button--small" onClick={saveMarkdown}>
                Save results (Markdown)
              </button>
              <button type="button" className="button button--secondary button--small" onClick={() => window.print()}>
                Save results (PDF)
              </button>
              <button type="button" className="button button--ghost button--small" onClick={reset}>
                Reset &amp; try again
              </button>
            </div>
          </div>

          <div className="major-grid">
            {results.matches.map((match, index) => {
              const { major } = match;
              const competitions = competitionsForMajor(major);
              return (
                <article className="major-card" key={major.id}>
                  <div className="major-card__head">
                    <h3>
                      {index + 1}. {major.name}
                    </h3>
                    <Badge tone={match.tier === 'best' ? 'positive' : match.tier === 'strong' ? 'outline' : 'muted'}>
                      {TIER_LABELS[match.tier]}
                    </Badge>
                  </div>
                  <p className="major-card__why">{explainMajorMatch(match)}</p>
                  <h4>Try before you commit</h4>
                  <ul className="major-card__try">
                    {major.tryNext.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                  {competitions.length > 0 ? (
                    <>
                      <h4>Relevant free competitions</h4>
                      <ul className="major-card__comps">
                        {competitions.map((competition) => {
                          const timing = competitionTiming(competition, today);
                          const inPortfolio = portfolio.has(competition.id);
                          return (
                            <li key={competition.id} className="major-card__comp">
                              <div>
                                <a href={competition.url} target="_blank" rel="noreferrer noopener">
                                  {competition.name}
                                </a>{' '}
                                <span className="cell-note">
                                  · {competition.feeKind === 'free' ? 'Free entry' : 'Paid entry'} ·{' '}
                                  {competition.deadline
                                    ? `Deadline ${formatDate(competition.deadline)}`
                                    : timing.status === 'upcoming' && competition.opensAt
                                      ? `Opens ${formatDate(competition.opensAt)}`
                                      : 'Dates TBC'}
                                </span>
                              </div>
                              {inPortfolio ? (
                                <Badge tone="positive">In portfolio ✓</Badge>
                              ) : (
                                <button
                                  type="button"
                                  className="button button--primary button--small"
                                  onClick={() => {
                                    portfolio.add(competition.id);
                                    setMessage(`Added ${competition.name} to your portfolio.`);
                                  }}
                                  aria-label={`Add ${competition.name} to my portfolio`}
                                >
                                  + Add to portfolio
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  ) : null}
                </article>
              );
            })}
          </div>

          <p className="cell-note">
            See something you like? <Link to="/competitions">Browse all free competitions →</Link> — deadlines and
            fees there were checked 25 Dec 2026; always confirm on the organizer’s site.
          </p>
        </section>
      ) : null}

      <p role="status" aria-live="polite" className={message ? 'inline-status' : 'visually-hidden'}>
        {message}
      </p>

      <Notice tone="info" title="How matching works — and its limits">
        <p>
          Matching is simple, visible arithmetic over your picks (interests weigh most, then work style, then favorite
          subjects) — computed on this device, with no account and no external service. It can’t know your grades,
          your country’s course catalogues, or what you’ll love in three years. Treat the top result as a hypothesis:
          do one beginner project from the card, enter one small free competition, and see if the work itself is fun.
        </p>
      </Notice>

      {results && results.matches.length > 0 ? (
        <section className="print-sheet" aria-hidden="true">
          <h1>Find My Major — UniScope</h1>
          <p>
            Generated {formatDate(new Date().toISOString().slice(0, 10))} from your answers on this device. Interests:{' '}
            {results.answers.interests.length > 0 ? results.answers.interests.map(interestLabel).join(', ') : '—'} ·
            Work style: {results.answers.style ? workStyleLabel(results.answers.style) : '—'} · Favorite subjects:{' '}
            {results.answers.subjects.length > 0 ? results.answers.subjects.map(subjectLabel).join(', ') : '—'}
          </p>
          {results.matches.map((match, index) => (
            <div key={match.major.id} className="print-major">
              <h2>
                {index + 1}. {match.major.name} ({TIER_LABELS[match.tier]})
              </h2>
              <p>{explainMajorMatch(match)}</p>
              <h3>Try before you commit</h3>
              <ul>
                {match.major.tryNext.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
              <h3>Relevant free competitions</h3>
              <ul>
                {competitionsForMajor(match.major).map((competition) => (
                  <li key={competition.id}>
                    {competition.name} — {competition.url} —{' '}
                    {competition.deadline ? `Deadline ${formatDate(competition.deadline)}` : competition.deadlineText} ·{' '}
                    {competition.feeKind === 'free' ? 'Free entry' : 'Paid entry'}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="print-foot">
            A match is a starting point, not a verdict. Competition details checked 25 Dec 2026 — confirm deadlines and
            eligibility on the official sites above.
          </p>
        </section>
      ) : null}
    </div>
  );
}
