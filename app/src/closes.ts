import { useEffect, useRef } from 'react';
import { INDEXES, fetchCloses, pricesFromCloses, type Closes, type Entity, type Kind } from '@inversions/shared';
import { DEMO, todayLocal, type Data, type Status } from './data';

// The user's own Twelve Data key: only on this device, like the Finnhub one.
const KEY = 'inversions:twelvedata-key';
const NEXT_RUN = 'inversions:closes-next';
const MISSING = 'inversions:closes-missing';
const BATCH = 8; // credits a minute on the free plan, one per ticker
const MINUTE = 65_000, HOUR = 3_600_000, DAY = 24 * HOUR;

export const getClosesKey = () => localStorage.getItem(KEY) ?? '';
export const setClosesKey = (k: string) => { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY); localStorage.removeItem(MISSING); localStorage.removeItem(NEXT_RUN); };
const missingNow = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(MISSING) ?? '{}'); } catch { return {}; } };

/** Tickers not downloaded today: what was ever owned first, then the indexes, then the watchlist. Uncovered ones wait a week. */
export function neededCloses(data: Data, today: string): string[] {
  const skip = missingNow();
  const fresh = new Set(data.closes.filter((c) => c.fetched >= today).map((c) => c.ticker));
  const all = [...data.purchases.map((p) => p.ticker), ...INDEXES.map((i) => i.id), ...data.watch.map((w) => w.ticker)];
  return [...new Set(all)].filter((t) => !fresh.has(t) && !(Date.now() - (skip[t] ?? 0) < 7 * DAY));
}

type Put = <K extends Kind>(kind: K, items: Entity[K][]) => Promise<void>;
const wait = (n: number) => localStorage.setItem(NEXT_RUN, String(Date.now() + n));

/** Downloads up to one minute's worth of tickers and stores them. Returns a message in Catalan. */
export async function refreshCloses(data: Data, put: Put): Promise<{ ok: boolean; message: string }> {
  const today = todayLocal(), need = neededCloses(data, today);
  if (!need.length) return { ok: true, message: "L'historial ja és al dia." };
  wait(MINUTE); // claim the run first so two tabs don't spend the same credits
  const twoYears = new Date(Date.now() - 730 * DAY).toISOString().slice(0, 10);
  const first = data.purchases.map((p) => p.date).sort()[0] ?? today;
  const start = first < twoYears ? new Date(Date.parse(first) - 10 * DAY).toISOString().slice(0, 10) : twoYears;
  const store = async (closes: Closes[], missing: string[]) => {
    if (missing.length) localStorage.setItem(MISSING, JSON.stringify({ ...missingNow(), ...Object.fromEntries(missing.map((t) => [t, Date.now()])) }));
    if (!closes.length) return;
    await put('closes', closes);
    const names = new Map([...data.watch, ...data.purchases].map((x) => [x.ticker, x.company]));
    const prices = pricesFromCloses(data.prices, names, closes);
    if (prices.length) await put('prices', prices);
  };
  const name = (t: string) => INDEXES.find((i) => i.id === t)?.name ?? t;
  try {
    const { closes, missing } = await fetchCloses(need.slice(0, BATCH), getClosesKey(), start, today);
    await store(closes, missing);
    const left = need.length - closes.length - missing.length;
    return { ok: true, message: [`Historial desat: ${closes.length ? closes.map((c) => name(c.ticker)).join(', ') : 'cap'}.`, missing.length && `El pla gratuït no té ${missing.map(name).join(', ')}.`, left > 0 && `En falten ${left}: continuarà sol d'aquí a un minut amb l'app oberta.`].filter(Boolean).join(' ') };
  } catch (e) {
    const err = e as { message?: string; code?: string; closes?: Closes[]; missing?: string[] };
    if (err.message === 'limit') {
      try { await store(err.closes ?? [], err.missing ?? []); } catch { /* the next run downloads them again */ }
      wait(5 * MINUTE);
      return { ok: false, message: "S'ha arribat al límit del pla gratuït de Twelve Data. L'app ho tornarà a provar d'aquí a cinc minuts." };
    }
    wait(HOUR);
    return {
      ok: false,
      message: err.code === '23514' ? "La base de dades encara no accepta l'historial: falta executar 0004_open_kinds.sql a l'editor SQL de Supabase."
        : err.message === 'key' ? 'Twelve Data no accepta la clau. Revisa-la.'
        : err.message === 'fx' ? "No s'ha pogut obtenir el tipus de canvi del BCE. No s'ha desat res."
        : "No s'ha pogut descarregar l'historial. Comprova la connexió.",
    };
  }
}

/** Keeps the closes up to date while the app is open: once a day, in batches of one minute. */
export function useAutoCloses(data: Data, status: Status, put: Put) {
  const latest = useRef({ data, put });
  latest.current = { data, put };
  useEffect(() => {
    if (DEMO || status !== 'live') return;
    const tick = () => {
      if (document.hidden || !getClosesKey() || Date.now() < Number(localStorage.getItem(NEXT_RUN) ?? 0)) return;
      void refreshCloses(latest.current.data, latest.current.put);
    };
    tick();
    const timer = setInterval(tick, 10_000);
    return () => clearInterval(timer);
  }, [status]);
}
