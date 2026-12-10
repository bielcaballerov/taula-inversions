import { schemas, type Entity, type Kind } from './schemas';
import type { DataStore } from './store';
import { DEFAULT_ACCOUNT } from './calc';

export const IMPORT_SOURCE = "Artefacte Taula d'inversions (importat)";

/** Shape of CONTEXT.md §5: the export of the old claude.ai artifact, which omits some required fields. */
export interface Seed {
  accounts: unknown[];
  purchases: { ticker: string; company: string; accountId?: string }[];
  prices: { ticker: string; company?: string; source?: string }[];
  plan: { ticker: string; company?: string }[];
  config: Record<string, unknown>;
  opportunities_to_follow?: string[];
}

export type Collections = { [K in Kind]?: Entity[K][] };

/** Fills the missing fields from data already in the seed (never invented) and validates everything. Throws on invalid data. */
export function seedToCollections(seed: Seed, today: string): Collections {
  const companyOf = (t: string) => seed.purchases.find((p) => p.ticker === t)?.company ?? t;
  const parse = <K extends Kind>(kind: K, rows: unknown[]) => rows.map((r) => schemas[kind].parse(r)) as Entity[K][];
  return {
    accounts: parse('accounts', seed.accounts),
    purchases: parse('purchases', seed.purchases.map((p) => ({ accountId: DEFAULT_ACCOUNT, ...p }))),
    prices: parse('prices', seed.prices.map((p) => ({ company: companyOf(p.ticker), source: IMPORT_SOURCE, ...p }))),
    plan: parse('plan', seed.plan.map((p) => ({ company: companyOf(p.ticker), ...p }))),
    config: parse('config', [{ style: 'net', ...seed.config }]),
    // Only tickers in the export: company names are left as the ticker until the user or /cartera fills them in.
    watch: parse('watch', (seed.opportunities_to_follow ?? []).map((ticker) => ({ ticker, company: ticker, addedAt: today }))),
  };
}

/** Writes the collections. Refuses if the store already has data, unless force, so a re-run can't overwrite later edits. */
export async function writeCollections(store: DataStore, data: Collections, { force = false } = {}) {
  if (!force) {
    for (const kind of Object.keys(data) as Kind[])
      if ((await store.list(kind)).length) throw new Error(`The store already has '${kind}' rows. Re-run with --force to overwrite.`);
  }
  for (const [kind, rows] of Object.entries(data) as [Kind, Entity[Kind][]][]) await store.put(kind, rows);
}

