import type { Institution } from '../../shared/types';
import { modelLivingCosts } from '../../shared/livingCosts';
import { deriveNameLineage } from '../../shared/lineage';

/**
 * Dataset enrichment step shared by the full ingest and by
 * `npm run enrich:costs` (which upgrades an already-built dataset file
 * without re-downloading sources):
 *
 *  - Living costs: attach a modeled profile to every record that does not
 *    already carry a source-checked/reported profile (research files win).
 *  - Lineage: resolve registry-reported parents (ROR relationships,
 *    OpenAlex parent_institution) to names/ids in this dataset, and fill
 *    name-grouped system names where no registry parent exists.
 */

export interface EnrichStats {
  modeledLivingCosts: number;
  keptLivingCosts: number;
  lineageRecords: number;
  registryParentsResolved: number;
  registryParentsUnresolved: number;
}

export function resolveRegistryLineage(records: Institution[]): { resolved: number; unresolved: number } {
  const byRor = new Map<string, Institution>();
  for (const record of records) {
    if (record.rorId) byRor.set(record.rorId, record);
  }
  let resolved = 0;
  let unresolved = 0;
  for (const record of records) {
    const lineage = record.lineage;
    if (!lineage?.parentRorId) continue;
    const parent = byRor.get(lineage.parentRorId);
    if (parent && parent.id !== record.id) {
      lineage.parent = {
        institutionId: parent.id,
        name: parent.names.primary,
        rorId: parent.rorId ?? lineage.parentRorId,
        openAlexId: lineage.parent?.openAlexId ?? null,
      };
      if (!lineage.systemName) {
        lineage.systemName = parent.names.primary;
        lineage.systemBasis = 'registry-reported';
      }
      resolved += 1;
    } else {
      unresolved += 1;
      // Keep the ROR link (it is still a verifiable registry claim) but
      // never invent a parent name for a record outside this dataset.
      if (lineage.parent) {
        lineage.parent.name = `Parent organisation (ROR ${lineage.parentRorId})`;
      }
    }
  }
  return { resolved, unresolved };
}

export function attachLivingCostsAndLineage(
  records: Institution[],
  modeledAt: string,
): EnrichStats {
  let modeledLivingCosts = 0;
  let keptLivingCosts = 0;
  for (const record of records) {
    if (record.livingCosts) {
      keptLivingCosts += 1;
    } else {
      const primary = record.locations.find((location) => location.city) ?? record.locations[0];
      record.livingCosts = modelLivingCosts({
        countryCode: record.country.code,
        region: record.region,
        city: primary?.city ?? null,
        latitude: primary?.latitude ?? null,
        modeledAt,
      });
      modeledLivingCosts += 1;
    }
    const derived = deriveNameLineage(record);
    if (derived) record.lineage = derived;
  }
  const { resolved, unresolved } = resolveRegistryLineage(records);
  return {
    modeledLivingCosts,
    keptLivingCosts,
    lineageRecords: records.filter((record) => record.lineage && (record.lineage.parent || record.lineage.systemName)).length,
    registryParentsResolved: resolved,
    registryParentsUnresolved: unresolved,
  };
}
