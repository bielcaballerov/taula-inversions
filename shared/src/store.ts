import type { SupabaseClient } from '@supabase/supabase-js';
import type { Entity, Kind } from './schemas';

/** Storage boundary: screens and MCP tools only talk to this, so the backend can change (Supabase → PocketBase). */
export interface DataStore {
  list<K extends Kind>(kind: K): Promise<Entity[K][]>;
  /** Insert or replace by key (see keyOf). */
  put<K extends Kind>(kind: K, items: Entity[K][]): Promise<void>;
  remove(kind: Kind, keys: string[]): Promise<void>;
}

/** Natural key of each row inside its collection. */
export function keyOf<K extends Kind>(kind: K, item: Entity[K]): string {
  const i = item as Record<string, unknown>;
  switch (kind) {
    case 'config': return 'main';
    case 'funds': return String(i.item);
    case 'history': return `${i.ticker}|${i.d}`;
    case 'prices': case 'closes': case 'dividends': case 'profiles': case 'watch': case 'analyses': case 'discarded': return String(i.ticker);
    default: return String(i.id);
  }
}

export class MemoryStore implements DataStore {
  private data = new Map<Kind, Map<string, unknown>>();
  private col(kind: Kind) {
    if (!this.data.has(kind)) this.data.set(kind, new Map());
    return this.data.get(kind)!;
  }
  async list<K extends Kind>(kind: K) { return [...this.col(kind).values()].map((v) => structuredClone(v)) as Entity[K][]; }
  async put<K extends Kind>(kind: K, items: Entity[K][]) { for (const it of items) this.col(kind).set(keyOf(kind, it), structuredClone(it)); }
  async remove(kind: Kind, keys: string[]) { for (const k of keys) this.col(kind).delete(k); }
}

/**
 * Rows live in table `docs` (see supabase/migrations). `userId` is written explicitly so the same class
 * works with the user's session (RLS checks it) and with the service-role key (MCP worker, import script).
 */
const PAGE = 1000;

export class SupabaseStore implements DataStore {
  constructor(private db: SupabaseClient, private userId: string) {}

  async list<K extends Kind>(kind: K): Promise<Entity[K][]> {
    // PostgREST cuts every answer at 1,000 rows without saying so: the price history would lose days.
    const out: Entity[K][] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.db.from('docs').select('data').eq('user_id', this.userId).eq('kind', kind).order('id').range(from, from + PAGE - 1);
      if (error) throw error;
      out.push(...data.map((r) => r.data as Entity[K]));
      if (data.length < PAGE) return out;
    }
  }

  async put<K extends Kind>(kind: K, items: Entity[K][]) {
    if (!items.length) return;
    const updated_at = new Date().toISOString();
    const rows = items.map((data) => ({ user_id: this.userId, kind, id: keyOf(kind, data), data, updated_at }));
    const { error } = await this.db.from('docs').upsert(rows, { onConflict: 'user_id,kind,id' });
    if (error) throw error;
  }

  async remove(kind: Kind, keys: string[]) {
    if (!keys.length) return;
    const { error } = await this.db.from('docs').delete().eq('user_id', this.userId).eq('kind', kind).in('id', keys);
    if (error) throw error;
  }
}
