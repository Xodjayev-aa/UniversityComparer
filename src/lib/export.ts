import type { Institution } from '../../shared/types';
import type { SavedInstitution } from './storage';
import type { ComparisonResult, CompareOptions } from './compare';
import { formatDate, formatFeeAmount, sourceAge } from './format';
import { formatCostRange } from './compare';
import { annualLivingRange, resolveLivingCosts } from '../../shared/livingCosts';
import { convertRange } from '../../shared/fx';
import { APPLICANT_LABELS, DEGREE_LABELS, FEE_COVERAGE_LABELS, subjectLabel } from '../../shared/taxonomy';
import { verificationInfo } from './labels';
import type { Competition } from '../../shared/competitions';
import { competitionSubjectLabel } from '../../shared/competitions';
import { PORTFOLIO_STATUS_LABELS, type PortfolioItem } from './portfolio';
import {
  competitionsForMajor,
  explainMajorMatch,
  interestLabel,
  workStyleLabel,
  type MajorAnswers,
  type MajorMatch,
} from '../../shared/majors';

function markdownCell(value: string | null | undefined): string {
  return (value ?? 'Not available').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value);
  // Prevent spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildShortlistCsv(items: SavedInstitution[], includeNotes = false): string {
  const headers = [
    'Name',
    'Country',
    'City',
    'Verification',
    'Scope basis',
    'Saved at',
    'Website',
    'Source-checked programmes',
    'Has source-checked fee data',
    'Est. annual living (modeled, USD)',
    'System / parent (lineage)',
    ...(includeNotes ? ['Private notes'] : []),
  ];
  const rows = items.map((item) => [
    item.summary.name,
    item.summary.country.name,
    item.summary.city ?? 'Not available',
    verificationInfo(item.summary.verificationLevel === 'source-checked' ? 'official-source-checked' : 'directory-only').label,
    item.summary.verificationLevel,
    item.savedAt.slice(0, 10),
    item.summary.website ?? 'Not available',
    item.summary.programs.count,
    item.summary.hasFeeFacts ? 'yes' : 'no source-checked fee fact',
    item.summary.livingAnnualUsd
      ? `${item.summary.livingAnnualUsd.min}-${item.summary.livingAnnualUsd.max} USD (${item.summary.livingCosts?.basis ?? 'modeled-estimate'})`
      : 'Not available',
    item.summary.lineage?.parent?.name ?? item.summary.lineage?.systemName ?? 'Not available',
    ...(includeNotes ? [item.notes] : []),
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function buildShortlistMarkdown(items: SavedInstitution[], includeNotes = false): string {
  const lines = [
    '# UniScope shortlist',
    '',
    `Exported ${new Date().toISOString().slice(0, 10)} from local shortlist data.`,
    'Saving is local to this browser. This export is a snapshot, not a live check.',
    includeNotes
      ? '**Private notes are included in this file. Do not share it publicly unless you intend to.**'
      : 'Private notes are not included.',
    '',
  ];
  for (const item of items) {
    lines.push(`## ${item.summary.name}`);
    lines.push('');
    lines.push(`- Country: ${item.summary.country.name}`);
    lines.push(`- City: ${item.summary.city ?? 'Not available'}`);
    lines.push(`- Verification: ${item.summary.verificationLevel === 'source-checked' ? 'Source-checked profile' : 'Directory record only'}`);
    lines.push(`- Saved: ${formatDate(item.savedAt.slice(0, 10))}`);
    lines.push(`- Website: ${item.summary.website ?? 'Not available'}`);
    lines.push(
      `- Source-checked programmes: ${item.summary.programs.count === 0 ? 'None in this release' : item.summary.programs.count}`,
    );
    lines.push(`- Source-checked fee data: ${item.summary.hasFeeFacts ? 'Yes (see profile)' : 'Not available'}`);
    if (includeNotes && item.notes.trim()) {
      lines.push('');
      lines.push('**Private note:**');
      lines.push('');
      lines.push(item.notes.trim());
    }
    lines.push('');
  }
  lines.push('---');
  lines.push(
    'UniScope does not rank universities by quality and does not promise admission, scholarships, visas or credential recognition. Always check official pages. Missing data is not zero.',
  );
  return lines.join('\n');
}

export function buildComparisonMarkdown(
  records: Institution[],
  result: ComparisonResult,
  options: CompareOptions,
): string {
  const lines = [
    '# UniScope comparison',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)}. This file contains public profile data only — no private notes.`,
    '',
    `Priority: ${options.priority}. Applicant category: ${APPLICANT_LABELS[options.applicantCategory]}.`,
    options.subject ? `Subject: ${subjectLabel(options.subject)}.` : 'Subject: any.',
    options.degree ? `Degree: ${DEGREE_LABELS[options.degree]}.` : 'Degree: not selected.',
    '',
    `## Outcome`,
    '',
    `**${result.outcome.title}**`,
    '',
    result.outcome.detail,
    '',
  ];

  if (result.costBasis) {
    lines.push(
      `Cost basis: ${APPLICANT_LABELS[result.costBasis.applicantCategory]}, ${DEGREE_LABELS[result.costBasis.degree]}, ${result.costBasis.academicYear}, ${FEE_COVERAGE_LABELS[result.costBasis.coverage as keyof typeof FEE_COVERAGE_LABELS] ?? result.costBasis.coverage}, currency ${result.costBasis.currency}.`,
      '',
    );
  }

  lines.push('## Side by side', '');
  lines.push(`| Field | ${records.map((record) => markdownCell(record.names.primary)).join(' | ')} |`);
  lines.push(`| --- | ${records.map(() => '---').join(' | ')} |`);
  const row = (label: string, values: string[]) => {
    lines.push(`| ${markdownCell(label)} | ${values.map(markdownCell).join(' | ')} |`);
  };

  row('Country', records.map((record) => record.country.name));
  row('City', records.map((record) => record.locations.find((l) => l.city)?.city ?? 'Not available'));
  row(
    'Verification',
    records.map((record) =>
      record.verification.level === 'source-checked'
        ? `Source-checked${record.verification.lastCheckedAt ? ` (read ${formatDate(record.verification.lastCheckedAt)})` : ''}`
        : 'Directory record only',
    ),
  );
  row('Teaching languages', records.map((record) => record.languages.join(', ') || 'Not available'));
  row('Programmes', records.map((record) => (record.programs.length ? `${record.programs.length} source-checked` : 'Not available')));
  row('Recognition', records.map((record) => (record.recognition.length ? `${record.recognition.length} source-checked entr${record.recognition.length === 1 ? 'y' : 'ies'}` : 'Not available')));

  const feeValues = result.evaluations.map((evaluation) => {
    if (!evaluation.selectedFee) return evaluation.feeNotComparableReason ?? 'Not available';
    const { fee, program } = evaluation.selectedFee;
    return `${formatFeeAmount(fee.amount)} (${fee.academicYear}, ${APPLICANT_LABELS[fee.applicantCategory]}, ${fee.unit}${program ? `, ${program.name}` : ', institution-wide'})`;
  });
  row('Annual fee (selected basis)', feeValues);

  const rangeOr = (value: { min: number; max: number; currency: string } | null | undefined) =>
    value ? formatCostRange(value) : 'Not available';
  row(
    'Housing / dorm (monthly)',
    records.map((record) => {
      const profile = resolveLivingCosts(record);
      return `${rangeOr(profile.housing.dormMonthly)} dorm · ${rangeOr(profile.housing.rentalMonthly)} rental (${profile.basis})`;
    }),
  );
  row(
    'Food (monthly)',
    records.map((record) => {
      const profile = resolveLivingCosts(record);
      return `${rangeOr(profile.food.mealPlanMonthly)} meal plan · ${rangeOr(profile.food.groceriesMonthly)} groceries`;
    }),
  );
  row(
    'Environment: utilities + transit (monthly)',
    records.map((record) => {
      const profile = resolveLivingCosts(record);
      const utilities = rangeOr(profile.environment.utilitiesMonthly);
      const transport = rangeOr(profile.environment.transportMonthly);
      return profile.environment.costOfLivingIndex !== null
        ? `${utilities} + ${transport} (COL ${profile.environment.costOfLivingIndex})`
        : `${utilities} + ${transport}`;
    }),
  );
  row(
    'Est. living total (annual, 9-mo)',
    records.map((record) => {
      const profile = resolveLivingCosts(record);
      const annual = annualLivingRange(profile);
      const usd = annual ? convertRange(annual, 'USD') : null;
      return `${rangeOr(annual)}${usd ? ` (${formatCostRange(usd)} at indicative FX)` : ''} — ${profile.basis}`;
    }),
  );
  row(
    'Est. annual total (tuition + living)',
    result.evaluations.map((evaluation) =>
      evaluation.estimatedAnnualTotal
        ? `${formatCostRange(evaluation.estimatedAnnualTotal)}${evaluation.estimatedIncludesTuition ? '' : ' (living only — tuition missing)'}`
        : 'Not available',
    ),
  );
  row(
    'Lineage (parent / system)',
    records.map((record) => {
      const lineage = record.lineage;
      if (!lineage) return 'Not available';
      const parent = lineage.parent ? `${lineage.parent.name} [${lineage.systemBasis ?? 'reported'}]` : '';
      const system = lineage.systemName ? `System: ${lineage.systemName}` : '';
      return [parent, system].filter(Boolean).join(' · ') || 'Not available';
    }),
  );

  const matchingValues = result.evaluations.map((evaluation) => {
    if (evaluation.programData === 'unavailable') return 'Programme data not available';
    if (evaluation.matchingPrograms.length === 0) return 'No matching programme listed';
    return evaluation.matchingPrograms.map((program) => program.name).join('; ');
  });
  row('Matching programmes', matchingValues);

  const lastChecked = records.map((record) =>
    record.verification.lastCheckedAt
      ? `${formatDate(record.verification.lastCheckedAt)} (${sourceAge(record.verification.lastCheckedAt)})`
      : 'Not source-checked',
  );
  row('Last source read', lastChecked);

  lines.push('', '## Trade-offs', '');
  for (const tradeoff of result.tradeoffs) {
    const record = records.find((item) => item.id === tradeoff.institutionId);
    lines.push(`### ${record?.names.primary ?? tradeoff.institutionId}`);
    for (const text of tradeoff.texts) lines.push(`- ${text}`);
    lines.push('');
  }

  lines.push('## Data gaps and limits', '');
  for (const gap of result.gaps) lines.push(`- ${gap}`);
  lines.push('');
  lines.push('## Sources');
  lines.push('');
  for (const record of records) {
    lines.push(`### ${record.names.primary}`);
    for (const source of record.sources.slice(0, 12)) {
      lines.push(
        `- ${source.title}: ${source.url} (${source.publisher ?? 'publisher not recorded'}; read ${formatDate(source.retrievedAt)})`,
      );
    }
    if (record.sources.length > 12) lines.push(`- ${record.sources.length - 12} more sources on the UniScope profile.`);
    lines.push('');
  }

  lines.push('---');
  lines.push(
    'No overall university-quality score is produced. Recommendations use only the dimensions shown and do not predict admission, scholarships, visas or recognition. Missing data is not zero or poor performance.',
  );
  return lines.join('\n');
}

export function downloadText(filename: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function exportFilename(prefix: string, extension: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

export interface PortfolioExportRow {
  competition: Competition;
  item: PortfolioItem;
}

function sortedPortfolioRows(rows: PortfolioExportRow[]): PortfolioExportRow[] {
  return [...rows].sort((a, b) => {
    const aDeadline = a.competition.deadline ?? '9999-12-31';
    const bDeadline = b.competition.deadline ?? '9999-12-31';
    if (aDeadline !== bDeadline) return aDeadline < bDeadline ? -1 : 1;
    return a.competition.name.localeCompare(b.competition.name, 'en');
  });
}

export function buildPortfolioMarkdown(rows: PortfolioExportRow[], includeNotes = false): string {
  const sorted = sortedPortfolioRows(rows);
  const lines = [
    '# My competitions portfolio — UniScope',
    '',
    `Exported ${new Date().toISOString().slice(0, 10)} from your UniScope portfolio (saved on this device only).`,
    includeNotes
      ? '**Your private notes are included in this file. Do not share it publicly unless you intend to.**'
      : 'Private notes are not included.',
    'Deadlines and fees were checked against organizer pages on the “verified” date shown per competition — always confirm on the official site before entering. “Free” means no entry fee; travel or materials may still cost.',
    '',
  ];
  for (const { competition, item } of sorted) {
    lines.push(`## ${competition.name}`);
    lines.push('');
    lines.push(`- Organizer: ${competition.organizer}`);
    lines.push(`- Official site: ${competition.url}`);
    lines.push(`- Format: ${competition.format}${competition.formatNote ? ` — ${competition.formatNote}` : ''}`);
    lines.push(`- Entry fee: ${competition.feeText}`);
    lines.push(`- Eligibility: ${competition.eligibilityNote}`);
    lines.push(`- Who can enter: ${competition.audienceText} · ${competition.teamText}`);
    lines.push(`- Subjects: ${competition.subjects.map(competitionSubjectLabel).join(', ')}`);
    lines.push(
      competition.deadline
        ? `- Deadline: ${formatDate(competition.deadline)} (${competition.deadlineText})`
        : `- Deadline: ${competition.deadlineText}`,
    );
    lines.push(`- My status: ${PORTFOLIO_STATUS_LABELS[item.status]}`);
    if (item.status === 'submitted') {
      lines.push(`- Year completed: ${item.yearCompleted?.trim() || 'Not recorded'}`);
      lines.push(`- Result / Award: ${item.resultAward?.trim() || 'Not recorded'}`);
      lines.push(`- Project / Certificate: ${item.projectLink?.trim() || 'Not recorded'}`);
    }
    lines.push(`- Added to portfolio: ${formatDate(item.addedAt.slice(0, 10))}`);
    lines.push(
      `- Data note: ${competition.basis === 'official-source-checked' ? 'Official details checked' : 'Reported — confirm on the official site'} ${formatDate(competition.verifiedAt)}`,
    );
    if (includeNotes && item.note.trim()) {
      lines.push('');
      lines.push('**My note:**');
      lines.push('');
      lines.push(item.note.trim());
    }
    lines.push('');
  }
  lines.push('---');
  lines.push(
    'UniScope lists competitions without ranking students or guaranteeing eligibility, prizes or admission outcomes. Eligibility is the organizer’s decision — read their rules.',
  );
  return lines.join('\n');
}

export function buildPortfolioCsv(rows: PortfolioExportRow[], includeNotes = false): string {
  const headers = [
    'Name',
    'Organizer',
    'Official site',
    'Format',
    'Entry fee',
    'Eligibility',
    'Audience',
    'Deadline (ISO)',
    'Deadline note',
    'Status',
    'Year completed',
    'Result / Award',
    'Project / Certificate link',
    'Added at',
    ...(includeNotes ? ['Private note'] : []),
  ];
  const dataRows = sortedPortfolioRows(rows).map(({ competition, item }) => [
    competition.name,
    competition.organizer,
    competition.url,
    competition.format,
    `${competition.feeKind}: ${competition.feeText}`,
    competition.eligibilityNote,
    competition.audienceText,
    competition.deadline ?? 'Not announced',
    competition.deadlineText,
    PORTFOLIO_STATUS_LABELS[item.status],
    item.status === 'submitted' ? (item.yearCompleted ?? '') : '',
    item.status === 'submitted' ? (item.resultAward ?? '') : '',
    item.status === 'submitted' ? (item.projectLink ?? '') : '',
    item.addedAt.slice(0, 10),
    ...(includeNotes ? [item.note] : []),
  ]);
  return [headers, ...dataRows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function buildMajorsMarkdown(matches: MajorMatch[], answers: MajorAnswers): string {
  const lines = [
    '# Find My Major — UniScope',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)} from your answers on this device. Nothing was uploaded.`,
    '',
    `Interests: ${answers.interests.length > 0 ? answers.interests.map(interestLabel).join(', ') : '—'}`,
    `Preferred work style: ${answers.style ? workStyleLabel(answers.style) : '—'}`,
    `Favorite subjects: ${answers.subjects.length > 0 ? answers.subjects.map(subjectLabel).join(', ') : '—'}`,
    '',
    'A match is a starting point, not a verdict. Try the beginner projects first — liking the work matters more than the label.',
    '',
  ];
  matches.forEach((match, index) => {
    const { major } = match;
    lines.push(`## ${index + 1}. ${major.name}`);
    lines.push('');
    lines.push(explainMajorMatch(match));
    lines.push('');
    lines.push('**Try before you commit:**');
    for (const step of major.tryNext) lines.push(`- ${step}`);
    const competitions = competitionsForMajor(major);
    if (competitions.length > 0) {
      lines.push('');
      lines.push('**Relevant free competitions to try:**');
      for (const competition of competitions) {
        lines.push(
          `- [${competition.name}](${competition.url}) — ${competition.deadline ? `deadline ${formatDate(competition.deadline)}` : competition.deadlineText} · ${competition.feeKind === 'free' ? 'Free entry' : competition.feeText}`,
        );
      }
    }
    lines.push('');
  });
  lines.push('---');
  lines.push(
    'UniScope does not choose for you and does not rank majors by earnings or prestige. Eligibility, deadlines and fees change — confirm on the organizer’s official site (competition details checked 25 Dec 2026).',
  );
  return lines.join('\n');
}
