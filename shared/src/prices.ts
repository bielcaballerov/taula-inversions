import { kinds, schemas, type Entity, type Kind, type Price } from './schemas';
import type { Collections } from './import';

export type PriceInput = Omit<Price, 'company'> & { company?: string; fx?: number };

/**
 * Turns incoming prices into rows to write. Shared by the MCP tool and the app's price button,
 * so both follow the same rules: a price never moves back in time, but its day always goes to the history.
 */
export function planPriceUpdate(existing: Price[], names: Map<string, string>, incoming: PriceInput[]) {
  const updated: string[] = [], skipped: { ticker: string; reason: string }[] = [];
  const rows: Entity['prices'][] = [], history: Entity['history'][] = [];
  for (const { fx, ...p } of incoming) {
    const old = existing.find((e) => e.ticker === p.ticker);
    const company = p.company ?? old?.company ?? names.get(p.ticker);
    if (!company) { skipped.push({ ticker: p.ticker, reason: 'unknown ticker: pass company' }); continue; }
    if (old && old.asOf > p.asOf) skipped.push({ ticker: p.ticker, reason: `stored price is newer (${old.asOf}); only history updated` });
    else { rows.push({ ...p, company }); updated.push(p.ticker); }
    history.push({ ticker: p.ticker, d: p.asOf, eur: p.priceEur, usd: p.priceUsd, fx });
  }
  return { rows, history, updated, skipped };
}

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export const FINNHUB_SOURCE = 'Finnhub (USD) + BCE via Frankfurter';

const madridDay = (unix: number) => new Date(unix * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

/**
 * Last trade price of each US ticker from Finnhub, converted to euros with the ECB rate from Frankfurter.
 * Uses the user's own key; called from the device, never through our servers.
 */
export async function fetchFinnhubPrices(tickers: string[], key: string, fetchFn: Fetch = fetch) {
  const fxRes = await fetchFn('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR');
  if (!fxRes.ok) throw new Error('fx');
  const fx = Number((await fxRes.json())?.rates?.EUR);
  if (!(fx > 0)) throw new Error('fx');

  const prices: PriceInput[] = [], missing: string[] = [];
  for (const t of tickers) { // one by one: the free plan allows ~60 calls a minute
    const r = await fetchFn(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(t)}&token=${encodeURIComponent(key)}`);
    if (r.status === 401 || r.status === 403) throw new Error('key');
    if (r.status === 429) throw new Error('limit');
    const q = r.ok ? await r.json() : null;
    if (!(q?.c > 0) || !(q?.t > 0)) { missing.push(t); continue; } // Finnhub answers 0 for symbols it doesn't cover
    const usd = Math.round(q.c * 100) / 100;
    prices.push({ ticker: t, priceUsd: usd, priceEur: Math.round(usd * fx * 100) / 100, fx, asOf: madridDay(q.t), source: FINNHUB_SOURCE });
  }
  return { prices, missing, fx };
}

// ---- Backup ----

export const BACKUP_APP = 'taula-inversions';

export function makeBackup(data: Collections, exportedAt: string) {
  const stored = Object.fromEntries(kinds.filter((k) => data[k]).map((k) => [k, data[k]])) as Collections; // callers may pass computed fields too
  return { app: BACKUP_APP, version: 1, exportedAt, data: stored };
}

/** Validates a backup file in full. Any invalid row rejects the whole file, so a bad file never writes half its data. */
export function parseBackup(text: string): { ok: true; data: Collections; count: number } | { ok: false; error: string } {
  let raw: any;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: 'No és un fitxer JSON vàlid.' }; }
  if (raw?.app !== BACKUP_APP || raw?.version !== 1 || typeof raw.data !== 'object' || !raw.data) return { ok: false, error: "No és una còpia d'aquesta app." };
  const data: Collections = {};
  let count = 0;
  for (const k of Object.keys(raw.data)) {
    if (!(kinds as string[]).includes(k)) return { ok: false, error: `Tipus de dades desconegut: ${k}.` };
    const list = raw.data[k];
    if (!Array.isArray(list)) return { ok: false, error: `Format incorrecte a ${k}.` };
    const parsed = [];
    for (const [i, item] of list.entries()) {
      const r = schemas[k as Kind].safeParse(item);
      if (!r.success) return { ok: false, error: `Fila ${i + 1} de ${k} no és vàlida: ${r.error.issues[0]?.path.join('.') || ''} ${r.error.issues[0]?.message ?? ''}`.trim() };
      parsed.push(r.data);
    }
    (data as any)[k] = parsed;
    count += parsed.length;
  }
  return { ok: true, data, count };
}

/**
 * Whether the US stock market (NYSE/Nasdaq) is in its regular session: Mon-Fri 9:30-16:00 New York time.
 * shortcut: ignores US holidays and half days (a refresh then just returns the last close), add a holiday list if that matters.
 */
export function usMarketOpen(now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday === 'Sat' || p.weekday === 'Sun') return false;
  const min = Number(p.hour) * 60 + Number(p.minute);
  return min >= 9 * 60 + 30 && min < 16 * 60;
}
