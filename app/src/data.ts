import { useEffect, useMemo, useState } from 'react';
import { createClient, type Session } from '@supabase/supabase-js';
import { MemoryStore, SupabaseStore, keyOf, kinds, dailyHistory, openLots, seed, seedToCollections, writeCollections, type DataStore, type Entity, type Kind, type Seed } from '@inversions/shared';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabase = url && key ? createClient(url, key) : null;

/** Dev only: `?demo` runs on the imported seed in memory, for screenshots without signing in. */
export const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');

// Loaded only in dev demo mode; tree-shaken from production builds.
const DEMO_EXTRAS = DEMO ? (await import('./demo')).demoExtras : null;

type Stored = { [K in Kind]: Entity[K][] };
/** Everything stored, plus `owned`: the purchases still held after the sales. Use it for anything about today's portfolio. */
export type Data = Stored & { owned: Entity['purchases'][]; /** Daily prices: downloaded closes plus the ones saved by the app */ daily: Entity['history'][] };
const empty = () => Object.fromEntries(kinds.map((k) => [k, []])) as unknown as Stored;

export const todayLocal = () => new Date().toLocaleDateString('sv-SE');

export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(DEMO ? ({ user: { id: 'demo', email: 'demo' } } as Session) : undefined);
  useEffect(() => {
    if (DEMO) return;
    if (!supabase) return setSession(null);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export type Status = 'loading' | 'live' | 'offline' | 'error';

/** All collections, kept in sync with Supabase in real time. The last copy is cached on the device so the app opens offline. */
export function useData(userId: string) {
  const cacheKey = `inversions:${userId}`;
  const [data, setData] = useState<Stored>(() => {
    try { return { ...empty(), ...JSON.parse(localStorage.getItem(cacheKey) ?? '{}') }; } catch { return empty(); }
  });
  const [status, setStatus] = useState<Status>('loading');
  const [store, setStore] = useState<DataStore | null>(null);

  useEffect(() => {
    let alive = true;
    let s: DataStore;
    let ready = Promise.resolve();
    if (DEMO) {
      const mem = new MemoryStore();
      s = mem;
      const own = sessionStorage.getItem('demo-data'); // your own local copy, for design screenshots
      ready = writeCollections(mem, own ? JSON.parse(own) : { ...seedToCollections(seed as Seed, todayLocal()), ...(DEMO_EXTRAS?.(todayLocal()) ?? {}) });
    } else s = new SupabaseStore(supabase!, userId);
    setStore(s);

    const load = async () => {
      try {
        await ready;
        const lists = await Promise.all(kinds.map((k) => s.list(k)));
        if (!alive) return;
        const next = Object.fromEntries(kinds.map((k, i) => [k, lists[i]])) as unknown as Stored;
        setData(next);
        if (!DEMO) localStorage.setItem(cacheKey, JSON.stringify(next));
        setStatus('live');
      } catch {
        if (alive) setStatus(localStorage.getItem(cacheKey) ? 'offline' : 'error');
      }
    };
    load();
    if (DEMO || !supabase) return () => { alive = false; };

    type Row = { kind: Kind; id: string; data: unknown };
    const channel = supabase
      .channel(`docs:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `user_id=eq.${userId}` }, (payload) => {
        setData((prev) => {
          const row = (payload.eventType === 'DELETE' ? payload.old : payload.new) as Row;
          if (!row?.kind || !(row.kind in prev)) return prev;
          const list = (prev[row.kind] as Entity[Kind][]).filter((x) => keyOf(row.kind, x) !== row.id);
          if (payload.eventType !== 'DELETE') list.push(row.data as Entity[Kind]);
          const next = { ...prev, [row.kind]: list };
          localStorage.setItem(cacheKey, JSON.stringify(next));
          return next;
        });
      })
      .subscribe((st) => { if (st === 'SUBSCRIBED') load(); }); // reload on (re)connect so nothing is missed
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [userId, cacheKey]);

  /** Writes through the store; the realtime echo (or a reload in demo) updates the screen. */
  const put = async <K extends Kind>(kind: K, items: Entity[K][]) => {
    if (!store) return;
    await store.put(kind, items);
    setData((prev) => {
      const keys = new Set(items.map((i) => keyOf(kind, i)));
      return { ...prev, [kind]: [...(prev[kind] as Entity[K][]).filter((x) => !keys.has(keyOf(kind, x))), ...items] };
    });
  };

  const remove = async (kind: Kind, keys: string[]) => {
    if (!store) return;
    await store.remove(kind, keys);
    setData((prev) => ({ ...prev, [kind]: (prev[kind] as Entity[Kind][]).filter((x) => !keys.includes(keyOf(kind, x))) }));
  };

  /** The user taps "Seguir": add to the watchlist and take it out of the discarded list (as the MCP tool does). */
  const follow = async (item: Omit<Entity['watch'], 'addedAt'>) => {
    await put('watch', [{ ...item, addedAt: todayLocal() }]);
    if (data.discarded.some((d) => d.ticker === item.ticker)) await remove('discarded', [item.ticker]);
  };

  const owned = useMemo(() => openLots(data.purchases, data.movements), [data.purchases, data.movements]);
  const daily = useMemo(() => dailyHistory(data.history, data.closes), [data.history, data.closes]);
  const full = useMemo<Data>(() => ({ ...data, owned, daily }), [data, owned, daily]);
  return { data: full, status, put, remove, follow };
}
