import { isDividend, isSale, purchaseCost, saleProceeds } from './movements';
import type { Dividend, Movement, Purchase, Sale } from './schemas';

/*
 * Spanish income tax on savings, for information only. Rules checked on 16/12/2026:
 * - Ley 35/2006 (BOE-A-2006-20764): FIFO (art. 37.2), fees in cost and proceeds (art. 35), losses with a repurchase within
 *   two months (art. 33.5.f), 25 % limit and four years to offset (art. 49), scale (arts. 66 and 76), foreign tax (art. 80).
 * - DGT V0778-25 and V0951-25: the two months also hold for shares listed in US markets. Unlisted shares have a year: not covered.
 * Common territory only: Navarre and the Basque Country have their own rules.
 */
const EPS = 1e-6;
export const SAVINGS_SCALE: [from: number, pct: number][] = [[0, 19], [6000, 21], [50_000, 23], [200_000, 27], [300_000, 30]];
/** Usual limit of the tax treaties, the United States' included. The tax office does not accept more. */
export const TREATY_PCT = 15;

export function savingsTax(base: number) {
  return SAVINGS_SCALE.reduce((t, [from, pct], i) => t + (Math.max(0, Math.min(base, SAVINGS_SCALE[i + 1]?.[0] ?? Infinity) - from) * pct) / 100, 0);
}

/** Same day `n` months away, or the last day of that month. */
export function addMonths(d: string, n: number) {
  const m = +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1 + n, y = Math.floor(m / 12), last = new Date(Date.UTC(y, (m % 12) + 1, 0)).getUTCDate();
  return `${y}-${String((m % 12) + 1).padStart(2, '0')}-${String(Math.min(+d.slice(8), last)).padStart(2, '0')}`;
}

export interface TaxSale {
  sale: Sale;
  lots: { date: string; shares: number; cost: number }[];
  cost: number; proceeds: number;
  /** proceeds − cost */
  gain: number;
  /** Loss that cannot be used yet because the same shares were bought back */
  deferred: number;
  /** Earlier deferred loss that can be used now, because the shares bought back were sold */
  released: number;
  /** What counts this year: gain + deferred − released */
  counts: number;
  /** For a loss: last day on which buying again would defer it */
  watchUntil: string | null;
}

/** Every sale as the tax office sees it: one queue per company whatever the account, oldest shares first. */
export function taxSales(purchases: Purchase[], movements: Movement[]): TaxSale[] {
  const lots = [...purchases].sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ p, left: p.shares, /** deferred loss waiting in these shares */ loss: 0, /** shares already matched with a loss */ taken: 0 }));
  const out: TaxSale[] = [];
  for (const sale of movements.filter(isSale).sort((a, b) => a.date.localeCompare(b.date))) {
    const from = addMonths(sale.date, -2), to = addMonths(sale.date, 2);
    const mine = lots.filter((l) => l.p.ticker === sale.ticker);
    const heldAtStart = purchases.filter((p) => p.ticker === sale.ticker && p.date < from).reduce((s, p) => s + p.shares, 0)
      - movements.filter(isSale).filter((m) => m.ticker === sale.ticker && m.date < from).reduce((s, m) => s + m.shares, 0);
    const used: TaxSale['lots'] = [];
    let need = sale.shares, released = 0;
    for (const l of mine) {
      if (need <= EPS) break;
      if (l.left <= EPS || l.p.date > sale.date) continue;
      const n = Math.min(l.left, need), back = (l.loss * n) / l.left;
      released += back;
      l.loss -= back;
      l.taken = Math.max(0, l.taken - n);
      l.left -= n;
      need -= n;
      used.push({ date: l.p.date, shares: n, cost: (purchaseCost(l.p) * n) / l.p.shares });
    }
    const cost = used.reduce((s, l) => s + l.cost, 0), proceeds = saleProceeds(sale), gain = proceeds - cost;
    const loss = Math.max(0, -gain) + released;
    let deferred = 0;
    if (loss > 0.005) {
      const window = mine.filter((l) => l.p.date >= from && l.p.date <= to);
      // Selling part of a single purchase is not buying back.
      const again = heldAtStart <= EPS && window.length <= 1 ? [] : window.filter((l) => l.left - l.taken > EPS);
      let open = sale.shares;
      for (const l of again) {
        const n = Math.min(open, l.left - l.taken);
        if (n <= EPS) continue;
        const part = (loss * n) / sale.shares;
        l.loss += part;
        l.taken += n;
        deferred += part;
        open -= n;
      }
    }
    out.push({ sale, lots: used, cost, proceeds, gain, deferred, released, counts: gain + deferred - released, watchUntil: loss > 0.005 ? to : null });
  }
  return out;
}

export interface TaxYear {
  year: number; sales: TaxSale[]; dividends: Dividend[];
  /** Gains and losses of the year, deferred ones apart */
  gains: number; gross: number; taxForeign: number; taxSpain: number;
  /** Losses of this and earlier years used now, against gains and against dividends */
  offsetGains: number; offsetDividends: number;
  base: number; tax: number; foreignCredit: number;
  /** tax − foreign credit − withheld in Spain. Negative: they would give it back */
  result: number;
  /** Losses left for the next years */
  carry: { year: number; amount: number }[];
}

/** One entry per year from the first movement to the current one, carrying unused losses for four years. */
export function taxYears(purchases: Purchase[], movements: Movement[], current: number): TaxYear[] {
  const all = taxSales(purchases, movements), divs = movements.filter(isDividend);
  const first = Math.min(current, ...[...all.map((s) => s.sale), ...divs].map((m) => +m.date.slice(0, 4)));
  let carry: TaxYear['carry'] = [];
  const out: TaxYear[] = [];
  for (let year = first; year <= current; year++) {
    const sales = all.filter((s) => +s.sale.date.slice(0, 4) === year), dividends = divs.filter((d) => +d.date.slice(0, 4) === year);
    const add = (f: (d: Dividend) => number) => dividends.reduce((s, d) => s + f(d), 0);
    const gains = sales.reduce((s, x) => s + x.counts, 0), gross = add((d) => d.gross), taxForeign = add((d) => d.taxForeign), taxSpain = add((d) => d.taxSpain);
    carry = carry.filter((c) => year - c.year <= 4).map((c) => ({ ...c }));
    let left = Math.max(0, gains), offsetGains = 0, offsetDividends = 0, room = gross * 0.25;
    for (const c of carry) { const n = Math.min(left, c.amount); left -= n; c.amount -= n; offsetGains += n; } // oldest first
    if (gains < 0) carry.push({ year, amount: -gains });
    // This year's loss goes before the ones from other years, and all of them share the 25 % limit.
    for (const c of [...carry].sort((a, b) => Number(b.year === year) - Number(a.year === year) || a.year - b.year)) { const n = Math.min(room, c.amount); room -= n; c.amount -= n; offsetDividends += n; }
    carry = carry.filter((c) => c.amount > 0.005);
    const base = left + gross - offsetDividends, tax = savingsTax(base);
    const foreign = dividends.filter((d) => d.taxForeign > 0);
    const average = base > 0 ? tax / base : 0;
    const foreignCredit = Math.min(foreign.reduce((s, d) => s + Math.min(d.taxForeign, (d.gross * TREATY_PCT) / 100), 0), average * Math.min(base, foreign.reduce((s, d) => s + d.gross, 0)));
    out.push({ year, sales, dividends, gains, gross, taxForeign, taxSpain, offsetGains, offsetDividends, base, tax, foreignCredit, result: tax - foreignCredit - taxSpain, carry });
  }
  return out.reverse();
}

/** Spreadsheet of a year: semicolons and decimal commas, as Spanish Excel and Numbers expect. */
export function taxCsv(y: TaxYear): string {
  const n = (v: number) => v.toFixed(2).replace('.', ','), shares = (v: number) => String(Math.round(v * 1e6) / 1e6).replace('.', ',');
  // Text that starts like a formula would run when opened.
  const t = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  return [
    ['Tipus', 'Empresa', 'Ticker', 'Data de compra', 'Data', 'Accions', "Valor d'adquisició", 'Valor de transmissió', 'Guany o pèrdua', 'Pèrdua ajornada', 'Dividend brut', 'Retingut a fora', 'Retingut a Espanya'],
    ...y.sales.flatMap((s) => s.lots.map((l) => { const part = l.shares / s.sale.shares, got = s.proceeds * part; return ['Venda', t(s.sale.company), t(s.sale.ticker), l.date, s.sale.date, shares(l.shares), n(l.cost), n(got), n(got - l.cost), n(s.deferred * part), '', '', '']; })),
    ...y.dividends.map((d) => ['Dividend', t(d.company), t(d.ticker), '', d.date, '', '', '', '', '', n(d.gross), n(d.taxForeign), n(d.taxSpain)]),
  ].map((r) => r.join(';')).join('\r\n');
}
