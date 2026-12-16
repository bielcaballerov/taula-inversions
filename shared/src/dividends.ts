import { DEFAULT_ACCOUNT, daysBetween } from './calc';
import { isDividend, isSale } from './movements';
import type { Movement, Payouts, Purchase } from './schemas';

const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
/** Same day of the next year (29 February becomes 1 March). */
const nextYear = (d: string) => new Date(Date.UTC(+d.slice(0, 4) + 1, +d.slice(5, 7) - 1, +d.slice(8))).toISOString().slice(0, 10);

type Item = Payouts['items'][number];
export interface ExpectedDividend {
  ticker: string; ex: string;
  /** Payment day; the ex-dividend day when the company has not said it */
  pay: string; payKnown: boolean;
  shares: number; perShare: number; currency: string;
  /** Gross, in EUR at the exchange rate of the download */
  gross: number;
  /** false = announced by the company; true = last year's payment repeated */
  estimate: boolean;
}

/** Shares held when the market closed the day before the ex-dividend day: those get the dividend. */
export function sharesBefore(purchases: Purchase[], movements: Movement[], ticker: string, ex: string) {
  const sum = (list: { ticker: string; date: string; shares: number }[]) => list.reduce((s, x) => (x.ticker === ticker && x.date < ex ? s + x.shares : s), 0);
  const n = sum(purchases) - sum(movements.filter(isSale));
  return n > 1e-6 ? n : 0;
}

/** A payment far above the usual one is a one-off: repeating it would promise money nobody has announced. */
function regular(items: Item[]): Item[] {
  if (items.length < 3) return items;
  const sorted = items.map((i) => i.amount).sort((a, b) => a - b), median = sorted[Math.floor((sorted.length - 1) / 2)]!;
  return items.filter((i) => i.amount <= median * 2.5);
}

/**
 * Dividends of the next 12 months for the shares held now: the announced ones, and then each payment of the last 12 months
 * repeated a year later when nothing announced takes its place. An estimate, not a promise: companies change or stop them.
 */
export function expectedDividends(payouts: Payouts[], purchases: Purchase[], movements: Movement[], today: string): ExpectedDividend[] {
  const end = addDays(today, 365), out: ExpectedDividend[] = [];
  for (const p of payouts) {
    const add = (i: Item, estimate: boolean) => {
      const pay = i.pay ?? i.ex, shares = sharesBefore(purchases, movements, p.ticker, i.ex);
      if (pay >= today && pay <= end && shares > 0)
        out.push({ ticker: p.ticker, ex: i.ex, pay, payKnown: !!i.pay, shares, perShare: i.amount, currency: p.currency, gross: shares * i.amount * p.eurRate, estimate });
    };
    const announced = p.items.filter((i) => i.ex > today);
    p.items.forEach((i) => add(i, false));
    for (const i of regular(p.items.filter((x) => x.ex <= today && x.ex > addDays(today, -365)))) {
      const ex = nextYear(i.ex);
      if (!announced.some((a) => Math.abs(daysBetween(a.ex, ex)) <= 45)) add({ ...i, ex, pay: i.pay ? nextYear(i.pay) : null }, true);
    }
  }
  return out.sort((a, b) => a.pay.localeCompare(b.pay) || a.ticker.localeCompare(b.ticker));
}

/** Announced dividends already paid (up to a year ago) for shares that were held, with no dividend recorded near the payment day. */
export function unrecordedDividends(payouts: Payouts[], purchases: Purchase[], movements: Movement[], today: string): ExpectedDividend[] {
  const free = movements.filter(isDividend), out: ExpectedDividend[] = [];
  const paid = payouts.flatMap((p) => p.items.map((i) => ({ p, i, pay: i.pay ?? i.ex }))).filter((x) => x.pay < today && x.pay > addDays(today, -365)).sort((a, b) => a.pay.localeCompare(b.pay));
  for (const { p, i, pay } of paid) {
    const shares = sharesBefore(purchases, movements, p.ticker, i.ex);
    if (!shares) continue;
    const found = free.findIndex((m) => m.ticker === p.ticker && daysBetween(pay, m.date) >= -5 && daysBetween(pay, m.date) <= 20);
    if (found >= 0) free.splice(found, 1); // one record settles one payment
    else out.push({ ticker: p.ticker, ex: i.ex, pay, payKnown: !!i.pay, shares, perShare: i.amount, currency: p.currency, gross: shares * i.amount * p.eurRate, estimate: false });
  }
  return out;
}

/** Per-share total of the last 12 months, in EUR. One-off payments included: it is what was really paid. */
export const yearlyPerShare = (p: Payouts, today: string) => p.items.filter((i) => i.ex <= today && i.ex > addDays(today, -365)).reduce((s, i) => s + i.amount, 0) * p.eurRate;

/** Which account to record a dividend in: the one that holds most shares of the company. */
export function accountHolding(purchases: Purchase[], ticker: string) {
  const by = new Map<string, number>();
  for (const p of purchases) if (p.ticker === ticker) by.set(p.accountId ?? DEFAULT_ACCOUNT, (by.get(p.accountId ?? DEFAULT_ACCOUNT) ?? 0) + p.shares);
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? DEFAULT_ACCOUNT;
}

// ---- Alpha Vantage ----

export const PAYOUTS_SOURCE = 'Alpha Vantage';
type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * Past and announced dividends of US-listed companies, with the user's own key (free plan: 25 calls a day).
 * An empty list means the source knows of none. If it fails halfway, the error carries what it already has.
 */
export async function fetchPayouts(tickers: string[], key: string, today: string, fetchFn: Fetch = fetch, pause = 1500): Promise<Payouts[]> {
  const fx = await fetchFn('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR');
  const eurRate = fx.ok ? Number((await fx.json())?.rates?.EUR) : 0;
  if (!(eurRate > 0)) throw new Error('fx');
  const out: Payouts[] = [], since = addDays(today, -3 * 365);
  const fail = (why: string) => Object.assign(new Error(why), { payouts: out });
  for (const [n, ticker] of tickers.entries()) {
    if (n) await new Promise((r) => setTimeout(r, pause)); // the free plan refuses bursts
    const r = await fetchFn(`https://www.alphavantage.co/query?function=DIVIDENDS&symbol=${encodeURIComponent(ticker)}&apikey=${encodeURIComponent(key)}`).catch(() => { throw fail('network'); });
    const body = r.ok ? await r.json() : null;
    if (!Array.isArray(body?.data)) {
      const why = String(body?.Information ?? body?.Note ?? ''); // may contain the key: never show it
      if (/rate limit|per day|per second|per minute|frequency/i.test(why)) throw fail('limit');
      if (why) throw fail('key');
      if (body?.['Error Message'] || (body && !Object.keys(body).length)) { out.push({ ticker, fetched: today, source: PAYOUTS_SOURCE, currency: 'USD', eurRate, items: [] }); continue; }
      throw fail('network');
    }
    const items: Item[] = (body.data as Record<string, unknown>[])
      .filter((d) => isDate(d.ex_dividend_date) && d.ex_dividend_date >= since && Number(d.amount) > 0)
      .map((d) => ({ ex: d.ex_dividend_date as string, pay: isDate(d.payment_date) ? d.payment_date : null, amount: Number(d.amount) }))
      .sort((a, b) => a.ex.localeCompare(b.ex));
    out.push({ ticker, fetched: today, source: PAYOUTS_SOURCE, currency: 'USD', eurRate, items });
  }
  return out;
}
