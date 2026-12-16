import { dividendNet, isDividend, isSale, purchaseCost, saleProceeds } from './movements';
import type { Closes, HistoryPoint, Movement, Price, Purchase } from './schemas';
import { periodSlice, type SeriesPoint } from './calc';

const DAY = 86_400_000;
const ms = (d: string) => Date.parse(d + 'T00:00:00Z');

/** Indexes to compare with, followed through a fund that tracks them, with dividends reinvested. */
export const INDEXES = [
  { id: 'IDX:URTH', symbol: 'URTH', name: 'MSCI World', fund: 'iShares MSCI World ETF' },
  { id: 'IDX:SPY', symbol: 'SPY', name: 'S&P 500', fund: 'SPDR S&P 500 ETF' },
] as const;
export const isIndex = (ticker: string) => ticker.startsWith('IDX:');

/** Daily prices of the companies: real closes win over the prices saved while the app was open. */
export function dailyHistory(history: HistoryPoint[], closes: Closes[]): HistoryPoint[] {
  const own = closes.filter((c) => !isIndex(c.ticker));
  if (!own.length) return history;
  const has = new Set(own.flatMap((c) => c.points.map(([d]) => `${c.ticker}|${d}`)));
  return [...history.filter((h) => !has.has(`${h.ticker}|${h.d}`)), ...own.flatMap((c) => c.points.map(([d, eur]) => ({ ticker: c.ticker, d, eur })))];
}

/** Price rows to write when a downloaded close is newer than the stored price, so every figure of the app agrees. */
export function pricesFromCloses(existing: Price[], names: Map<string, string>, closes: Closes[]): Price[] {
  return closes.flatMap((c) => {
    const [asOf, close] = c.points.at(-1)!, old = existing.find((p) => p.ticker === c.ticker);
    const company = old?.company ?? names.get(c.ticker);
    if (isIndex(c.ticker) || !company || (old && old.asOf >= asOf)) return [];
    return [{ ticker: c.ticker, company, priceEur: Math.round(close * 100) / 100, asOf, source: c.source }];
  });
}

/** An index with no close after the first day can't say how it moved since then. */
const covers = (days: Pick<Day, 'd'>[], index: Closes) => days.length < 2 || index.points.at(-1)![0] > days[0]!.d;

export interface Day { d: string; value: number; in: number; out: number; /** Return since the first day, in % */ ttwror: number; /** Distance to the highest point so far, in % (0 or less) */ drawdown: number }

/**
 * Value of the shares and money moved on each day with a price, with the true time-weighted return chained day by day:
 * what was held is valued at the price of the trade just before money moves, so a purchase never dilutes the gain made
 * until then. It measures the companies, not the timing of the money.
 */
export function performanceDays(purchases: Purchase[], movements: Movement[], prices: Price[], history: HistoryPoint[], today: string): Day[] {
  // Without any price there is no return to measure: the ticker is left out whole, money included.
  const known = new Set([...prices.map((p) => p.ticker), ...history.filter((h) => h.eur).map((h) => h.ticker)]);
  const buys = purchases.filter((p) => known.has(p.ticker) && p.date <= today);
  const moves = movements.filter((m) => m.type !== 'aportacio' && known.has(m.ticker) && m.date <= today);
  const first = buys.map((p) => p.date).sort()[0];
  if (!first) return [];

  const quotes = new Map<string, Map<string, number>>(); // day → ticker → price; later writes win
  const set = (d: string, t: string, eur: number) => (quotes.get(d) ?? quotes.set(d, new Map()).get(d)!).set(t, eur);
  for (const p of buys) set(p.date, p.ticker, p.price);
  for (const m of moves) if (isSale(m)) set(m.date, m.ticker, m.price);
  const owned = new Set(buys.map((p) => p.ticker));
  for (const h of history) if (h.eur && owned.has(h.ticker)) set(h.d, h.ticker, h.eur);
  for (const p of prices) if (owned.has(p.ticker)) set(p.asOf, p.ticker, p.priceEur);
  const now = new Map(prices.map((p) => [p.ticker, p.priceEur]));

  const days = [...new Set([...quotes.keys(), ...moves.map((m) => m.date), today])].filter((d) => d <= today).sort();
  const last = new Map<string, number>(), held = new Map<string, number>();
  const out: Day[] = [];
  let before = 0, index = 1, peak = 1;
  for (const d of days) {
    // Just before today's trades: held shares of the traded companies at the price of the trade.
    const trade = new Map([...buys, ...moves.filter(isSale)].filter((x) => x.date === d).map((x) => [x.ticker, x.price]));
    let mid = 0;
    held.forEach((n, t) => { if (n > 1e-6) mid += n * (trade.get(t) ?? last.get(t) ?? 0); });
    quotes.get(d)?.forEach((eur, t) => last.set(t, eur));
    if (d === today) now.forEach((eur, t) => last.set(t, eur));
    if (d < first) continue;
    let moneyIn = 0, moneyOut = 0;
    for (const p of buys) if (p.date === d) { moneyIn += purchaseCost(p); held.set(p.ticker, (held.get(p.ticker) ?? 0) + p.shares); }
    for (const m of moves) {
      if (m.date !== d) continue;
      if (isSale(m)) { moneyOut += saleProceeds(m); held.set(m.ticker, Math.max(0, (held.get(m.ticker) ?? 0) - m.shares)); }
      else if (isDividend(m)) moneyOut += dividendNet(m);
    }
    let value = 0;
    held.forEach((n, t) => { if (n > 1e-6) value += n * (last.get(t) ?? 0); });
    if (before > 0) index *= mid / before;
    const base = mid + moneyIn;
    if (base > 0) index *= (value + moneyOut) / base;
    peak = Math.max(peak, index);
    out.push({ d, value, in: moneyIn, out: moneyOut, ttwror: (index - 1) * 100, drawdown: (index / peak - 1) * 100 });
    before = value;
  }
  return out;
}

/**
 * Internal rate of return: it does take the timing of the money into account. `period` is the return over the whole time,
 * `annual` the yearly rate. Under a year only `period` means something: a bad month turned into a yearly rate scares for nothing.
 */
export function irr(days: Day[]): { period: number; annual: number | null } | null {
  const end = days.at(-1), start = days[0];
  if (!end || !start || end.d === start.d) return null;
  const total = ms(end.d) - ms(start.d);
  // Time goes from 0 to 1 over the whole period, so the solved rate is the return of the period.
  const flows = days.map((x) => ({ t: (ms(x.d) - ms(start.d)) / total, v: x.out - x.in + (x === end ? x.value : 0) })).filter((f) => f.v);
  if (!flows.some((f) => f.v > 0) || !flows.some((f) => f.v < 0)) return null;
  const npv = (r: number) => flows.reduce((s, f) => s + f.v / (1 + r) ** f.t, 0);
  let lo = -0.9999, hi = 1;
  while (npv(hi) > 0 && hi < 1e6) hi *= 2;
  if (npv(lo) < 0 || npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
  const period = (lo + hi) / 2, years = total / DAY / 365;
  return { period: period * 100, annual: years >= 1 ? ((1 + period) ** (1 / years) - 1) * 100 : null };
}

const lookup = (points: [string, number][]) => (d: string) => {
  let lo = 0, hi = points.length; // first point after d
  while (lo < hi) { const mid = (lo + hi) >> 1; if (points[mid]![0] <= d) lo = mid + 1; else hi = mid; }
  return points[lo - 1]?.[1];
};

/** Return of an index over the same days, in %. Empty when its closes don't reach back to the first day. */
export function indexSeries(days: Pick<Day, 'd'>[], index: Closes | undefined): SeriesPoint[] {
  if (!days.length || !index || !covers(days, index)) return [];
  const at = lookup(index.points), base = at(days[0]!.d);
  return base ? days.map(({ d }) => ({ d, v: (at(d)! / base - 1) * 100 })) : [];
}

/** What the same money, moved on the same days, would be worth in the index. null when it can't be told. */
export function sameMoney(days: Day[], index: Closes | undefined): { value: number; gain: number } | null {
  if (!days.length || !index || !covers(days, index)) return null;
  const at = lookup(index.points);
  let units = 0, put = 0;
  for (const x of days) {
    if (!x.in && !x.out) continue;
    const p = at(x.d);
    if (!p) return null;
    units += (x.in - x.out) / p;
    put += x.in - x.out;
    if (units < 0) return null; // more was taken out than the index would have had
  }
  const value = units * at(days.at(-1)!.d)!;
  return { value, gain: value - put };
}

/** Deepest fall from a peak, with the day of the peak, of the bottom and of the recovery (null if not recovered). */
export function maxDrawdown(days: Day[]) {
  if (!days.length) return null;
  const low = days.reduce((a, b) => (b.drawdown < a.drawdown ? b : a));
  if (low.drawdown > -1e-9) return null;
  const i = days.indexOf(low);
  const peak = days.slice(0, i).reverse().find((x) => x.drawdown > -1e-9);
  return { pct: low.drawdown, from: (peak ?? days[0]!).d, to: low.d, recovered: days.slice(i).find((x) => x.drawdown > -1e-9)?.d ?? null };
}

/**
 * The last `length` days (null = all) as if they were the whole story: the value on the first day counts as money put in,
 * and return and falls start again from there.
 */
export function performanceSlice(days: Day[], today: string, length: number | null): Day[] {
  const part = periodSlice(days.map((x) => ({ d: x.d, v: 0 })), today, length);
  const rest = days.slice(days.length - part.length), first = rest[0];
  if (!first || rest.length === days.length) return days;
  const base = 1 + first.ttwror / 100;
  let peak = 1;
  return rest.map((x, i) => {
    const index = (1 + x.ttwror / 100) / base;
    peak = Math.max(peak, index);
    return { ...x, ...(i === 0 && { in: x.value, out: 0 }), ttwror: (index - 1) * 100, drawdown: (index / peak - 1) * 100 };
  });
}

/** Return of each calendar month, in %, from a series of accumulated returns. The first and last months can be partial. */
export function monthlyReturns(series: SeriesPoint[]): { month: string; pct: number }[] {
  const ends = new Map<string, number>();
  for (const p of series) ends.set(p.d.slice(0, 7), 1 + p.v / 100);
  let before = 1;
  return [...ends].map(([month, v]) => { const pct = before > 0 ? (v / before - 1) * 100 : 0; before = v; return { month, pct }; });
}

/** Average of the last `n` closes on each day that has them. */
export function movingAverage(series: SeriesPoint[], n: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  let sum = 0;
  series.forEach((p, i) => {
    sum += p.v;
    if (i >= n) sum -= series[i - n]!.v;
    if (i >= n - 1) out.push({ d: p.d, v: sum / n });
  });
  return out;
}

// ---- Daily closes from Twelve Data ----

export const CLOSES_SOURCE = 'Twelve Data (USD) + BCE via Frankfurter';
type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

/**
 * Daily closes in euros since `start`, with the user's own key. One credit per ticker; the free plan gives 8 a minute.
 * Companies are adjusted for splits only (their dividends are recorded as movements); indexes also for dividends.
 * Today's unfinished session is left out.
 */
export async function fetchCloses(tickers: string[], key: string, start: string, today: string, fetchFn: Fetch = fetch): Promise<{ closes: Closes[]; missing: string[] }> {
  const fxRes = await fetchFn(`https://api.frankfurter.dev/v1/${new Date(ms(start) - 10 * DAY).toISOString().slice(0, 10)}..?base=USD&symbols=EUR`);
  if (!fxRes.ok) throw new Error('fx');
  const fx = lookup(Object.entries((await fxRes.json())?.rates ?? {}).map(([d, r]): [string, number] => [d, (r as { EUR: number }).EUR]).sort(([a], [b]) => a.localeCompare(b)));
  if (!fx(today)) throw new Error('fx');

  const closes: Closes[] = [], missing: string[] = [];
  for (const ticker of tickers) {
    const symbol = INDEXES.find((i) => i.id === ticker)?.symbol ?? ticker;
    const q = new URLSearchParams({ symbol, interval: '1day', start_date: start, outputsize: '5000', order: 'ASC', country: 'United States', adjust: isIndex(ticker) ? 'all' : 'splits', apikey: key });
    const r = await fetchFn(`https://api.twelvedata.com/time_series?${q}`);
    const body = await r.json().catch(() => null);
    const code = body?.code ?? r.status; // errors can come with HTTP 200
    if (code === 401) throw new Error('key');
    if (code === 429) throw Object.assign(new Error('limit'), { closes, missing });
    // A listing in another currency would silently give wrong euros.
    if (!Array.isArray(body?.values) || body.meta?.currency !== 'USD') { missing.push(ticker); continue; }
    const points: [string, number][] = [];
    for (const v of body.values) {
      const d = String(v.datetime).slice(0, 10), usd = Number(v.close), rate = fx(d);
      if (d < today && usd > 0 && rate) points.push([d, Math.round(usd * rate * 10_000) / 10_000]);
    }
    if (points.length) closes.push({ ticker, fetched: today, source: CLOSES_SOURCE, points }); else missing.push(ticker);
  }
  return { closes, missing };
}
