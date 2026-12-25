import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import type { CoverageStats, Institution } from '../shared/types';
import { institutionDatasetSchema } from '../shared/schema';
import { attachLivingCostsAndLineage } from './ingest/enrich';
import { buildCoverage, renderCoverageMarkdown, type HistoryEntry } from './lib/coverage';

/**
 * Upgrade an already-built dataset in place: attach modeled living-cost
 * profiles and lineage to every record, validate the whole dataset, and
 * rewrite institutions.json.gz + coverage.json. No network access needed.
 *
 * Usage: npm run enrich:costs [-- --date=2026-12-25] [--no-history]
 */

async function writeAtomic(filePath: string, contents: string | Buffer): Promise<void> {
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, contents);
  await rename(temporary, filePath);
}

function argValue(flag: string): string | undefined {
  const found = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return found ? found.split('=')[1] : undefined;
}

async function main(): Promise<void> {
  const dataDir = path.resolve(process.env.UNISCOPE_DATA_DIR ?? path.join(process.cwd(), 'data', 'build'));
  const gzPath = path.join(dataDir, 'institutions.json.gz');
  const modeledAt = argValue('--date') ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(modeledAt)) throw new Error('--date must be YYYY-MM-DD');

  const parsed = JSON.parse(gunzipSync(await readFile(gzPath)).toString('utf8')) as {
    schemaVersion: 1;
    generatedAt: string;
    directoryAsOf: string;
    sources: CoverageStats['sources'];
    institutions: Institution[];
  };
  const records = parsed.institutions;
  console.info(`[enrich] ${records.length.toLocaleString('en')} records from ${gzPath}`);
  const stats = attachLivingCostsAndLineage(records, modeledAt);
  const generatedAt = new Date().toISOString();
  const dataset = { ...parsed, generatedAt, institutions: records };

  const validated = institutionDatasetSchema.safeParse(dataset);
  if (!validated.success) {
    console.error(`[enrich] validation failed (${validated.error.issues.length} issues):`);
    for (const issue of validated.error.issues.slice(0, 25)) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const json = JSON.stringify(validated.data);
  const gzip = gzipSync(Buffer.from(json, 'utf8'), { level: 9 });
  await mkdir(dataDir, { recursive: true });
  await writeAtomic(gzPath, gzip);

  let history: CoverageStats['updateHistory'] = [];
  try {
    const existing = JSON.parse(await readFile(path.join(dataDir, 'history.json'), 'utf8')) as unknown;
    if (Array.isArray(existing)) history = existing as HistoryEntry[];
  } catch {
    history = [];
  }
  if (!process.argv.includes('--no-history')) {
    const day = generatedAt.slice(0, 10);
    history = history.filter((entry) => entry.at.slice(0, 10) !== day);
    history.push({
      at: generatedAt,
      sources: parsed.sources.map((source) => ({ id: source.id, release: source.release, retrievedAt: source.retrievedAt })),
      totals: {
        records: records.length,
        recordsWithLivingCosts: stats.modeledLivingCosts + stats.keptLivingCosts,
      },
      note: `Living-cost + lineage enrichment (${modeledAt}): modeled profiles attached, registry parents resolved.`,
    });
    history = history.slice(-50);
  }
  await writeAtomic(path.join(dataDir, 'history.json'), `${JSON.stringify(history, null, 2)}\n`);

  const coverage = buildCoverage({
    records,
    sources: parsed.sources,
    generatedAt,
    directoryAsOf: parsed.directoryAsOf,
    history,
  });
  await writeAtomic(path.join(dataDir, 'coverage.json'), `${JSON.stringify(coverage, null, 2)}\n`);
  await writeAtomic(path.join(process.cwd(), 'docs', 'COVERAGE.md'), `${renderCoverageMarkdown(coverage)}\n`);

  console.info(
    `[enrich] done: ${stats.modeledLivingCosts.toLocaleString('en')} modeled living-cost profiles, ` +
      `${stats.keptLivingCosts.toLocaleString('en')} kept, lineage on ${stats.lineageRecords.toLocaleString('en')} records ` +
      `(${stats.registryParentsResolved} registry parents resolved). Wrote ${(gzip.length / 1024 / 1024).toFixed(2)} MB gzip.`,
  );
}

main().catch((error: unknown) => {
  console.error('[enrich] failed:', error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
