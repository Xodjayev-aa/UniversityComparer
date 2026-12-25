import type { Institution, InstitutionLineage, LineageClassification } from './types.js';

/**
 * Lineage derivation: institutional parent/system relationships.
 *
 * Two evidence grades, never blended in the UI:
 *  - 'registry-reported': a registry (ROR relationships / OpenAlex
 *    parent_institution) explicitly reported the parent. Shown as fact.
 *  - 'name-grouping': inferred from the name pattern alone (e.g. every
 *    "University of California, …" campus). Shown as a grouping hint with
 *    its basis labeled — it is NOT a verified legal parent organisation.
 *
 * This module is pure and shared by ingestion (stored lineage), the server
 * (dataset-wide branch/sibling resolution) and tests.
 */

const KNOWN_SYSTEMS = [
  'University of California',
  'University of Texas',
  'University of Wisconsin',
  'University of Minnesota',
  'University of Illinois',
  'University of Michigan',
  'Pennsylvania State University',
  'California State University',
  'State University of New York',
  'City University of New York',
  'University of North Carolina',
  'University of Colorado',
  'University of Houston System',
  'Texas A&M University System',
  'University of Louisiana System',
  'University of Maryland',
  'Rutgers',
  'University of Washington',
  'Ohio State University',
  'Indiana University',
  'Purdue University',
  'University of Arkansas System',
  'University of Missouri System',
  'University of Nebraska',
  'University of Tennessee',
  'University of Georgia',
  'University of Florida',
  'Florida State University',
  'University of South Florida',
  'Arizona State University',
  'University of Arizona',
  'University of Oregon',
  'Oregon State University',
  'Washington State University',
  'University of Utah',
  'Utah State University',
  'UNAM',
  'Universidad Nacional Autónoma de México',
  'National University of Ireland',
  'University of London',
  'University of Wales',
  'University of Cambridge',
  'University of Oxford',
  'Federal University of',
  'University of the Philippines',
  'University of Santo Tomas',
] as const;

function titleCaseSystem(value: string): string {
  return value.trim();
}

/**
 * Return the university-system name for a campus/branch-style institution
 * name, or null when no system pattern is detectable. Conservative by
 * design: grouping is only suggested for recognizable system patterns.
 */
export function systemNameFor(name: string): string | null {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return null;

  for (const system of KNOWN_SYSTEMS) {
    if (clean.toLowerCase().startsWith(system.toLowerCase())) {
      // A bare system name ("University of California" alone) is the system
      // itself, not a branch of it — still useful as its systemName.
      return titleCaseSystem(system);
    }
  }

  // "X University at Y" / "X University of Y at Z" locative campuses.
  const atMatch = clean.match(/^(.*?)\s+at\s+[A-ZÀ-ÿ][^()[\]]*$/);
  if (atMatch?.[1] && /\buniversit|\binstitute\b|\bcollege\b/i.test(atMatch[1])) {
    return titleCaseSystem(atMatch[1]);
  }

  // "X – Y Campus" / "X (Y Campus)" / "X Campus" suffixes.
  const campusSuffix = clean.match(/^(.*?)[\s\-–—(]+(?:[A-Za-zÀ-ÿ' ]+?\s+)?campus\)?$/i);
  if (campusSuffix?.[1] && /\buniversit|\binstitute\b|\bcollege\b/i.test(campusSuffix[1])) {
    return titleCaseSystem(campusSuffix[1].replace(/[\s,\-–—(]+$/, ''));
  }

  // "University of <Place>, <City>" comma locatives (common in the US).
  const comma = clean.match(/^(University of [^,]+),\s*\S[^,]*$/i);
  if (comma?.[1]) return titleCaseSystem(comma[1]);

  return null;
}

export function classificationFor(
  input: { name: string; hierarchyLevel?: number | null; hasRegistryParent?: boolean },
): LineageClassification {
  if (/\bcampus\b/i.test(input.name)) return 'campus';
  if (input.hasRegistryParent && (input.hierarchyLevel ?? 0) >= 2) return 'affiliated';
  if (input.hierarchyLevel !== null && input.hierarchyLevel !== undefined && input.hierarchyLevel >= 2) return 'affiliated';
  return 'main';
}

function emptyAffiliated(): InstitutionLineage['affiliated'] {
  return [];
}

/**
 * Derive stored lineage for a record without a registry-reported parent.
 * Registry parents are attached at ingestion (directory/openalex modules)
 * and take precedence: this function only fills systemName by grouping.
 */
export function deriveNameLineage(record: Pick<Institution, 'names' | 'lineage'>): InstitutionLineage | null {
  const existing = record.lineage;
  if (existing) {
    if (existing.systemName) return existing;
    const system = systemNameFor(record.names.primary);
    return system
      ? { ...existing, systemName: system, systemBasis: existing.systemBasis ?? 'name-grouping' }
      : existing;
  }
  const system = systemNameFor(record.names.primary);
  if (!system) return null;
  return {
    parent: null,
    parentRorId: null,
    systemName: system,
    systemBasis: 'name-grouping',
    classification: classificationFor({ name: record.names.primary }),
    branches: emptyAffiliated(),
    affiliated: [],
  };
}

export function systemKeyFor(lineage: InstitutionLineage | null | undefined): string | null {
  if (!lineage?.systemName) return null;
  return lineage.systemName.toLowerCase().replace(/\s+/g, ' ').trim() || null;
}
