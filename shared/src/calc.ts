import { dividendNet, isDividend, isSale, matchSales, purchaseCost, saleProceeds } from './movements';
import type { Account, Config, HistoryPoint, Movement, PlanTranche, Price, Purchase } from './schemas';

export const DEFAULT_ACCOUNT = 'tr';
export const STALE_DAYS = 30;

export interface Position {
  ticker: string;
  company: string;
  shares: number;
  /** Σ(shares × price + fee) */
  invested: number;
  /** null when there is no price: never guess one */
  price: Price | null;
  value: number | null;
  pl: number | null;
  plPct: number | null;
  /** % of total stock value, null when value is unknown */
  weight: number | null;
}

export interface Alert { kind: 'pes' | 'tema' | 'pressupost' | 'efectiu' | 'antic' | 'preu'; message: string }

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);

export function positions(purchases: Purchase[], prices: Price[], accountId?: string): Position[] {
  const byTicker = new Map<string, Position>();
  for (const p of purchases) {
    if (accountId && (p.accountId ?? DEFAULT_ACCOUNT) !== accountId) continue;
    const pos = byTicker.get(p.ticker) ?? { ticker: p.ticker, company: p.company, shares: 0, invested: 0, price: null, value: null, pl: null, plPct: null, weight: null };
    pos.shares += p.shares;
    pos.invested += p.shares * p.price + p.fee;
    byTicker.set(p.ticker, pos);
  }
  const list = [...byTicker.values()];
  for (const pos of list) {
    pos.price = prices.find((pr) => pr.ticker === pos.ticker) ?? null;
    if (!pos.price) continue;
    pos.value = pos.shares * pos.price.priceEur;
    pos.pl = pos.value - pos.invested;
    pos.plPct = (pos.pl / pos.invested) * 100;
  }
  const total = sum(list.map((p) => p.value ?? 0));
  for (const pos of list) if (pos.value !== null && total > 0) pos.weight = (pos.value / total) * 100;
  return list;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Cash + stock positions (only for 'accions' accounts) + manually valued items. Unpriced positions count as 0. */
export function accountValue(acc: Account, purchases: Purchase[], prices: Price[]): number {
  const stocks = acc.type === 'accions' ? sum(positions(purchases, prices, acc.id).map((p) => p.value ?? 0)) : 0;
  return acc.cash + stocks + sum(acc.items.map((i) => i.value));
}

export const netWorth = (accounts: Account[], purchases: Purchase[], prices: Price[]) =>
  sum(accounts.map((a) => accountValue(a, purchases, prices)));

/** Months to reach a target with monthly contributions only, ignoring returns. null if it can't be reached that way. */
export function goalMonths(target: number, current: number, monthly: number): number | null {
  if (current >= target) return 0;
  if (monthly <= 0) return null;
  return Math.ceil((target - current) / monthly);
}

export const DEFAULT_STOCK_CAP = 4000;
/** The user's ceiling for money put in individual shares. It replaces the old `budget`. */
export const stockCap = (config: Pick<Config, 'rules'>) => config.rules.stockCapEur ?? DEFAULT_STOCK_CAP;

/** Money already put in shares (with fees), pending tranches, and what is left under the ceiling. */
export function capUsage(purchases: Purchase[], plan: PlanTranche[], cap: number) {
  const invested = sum(purchases.map((p) => p.shares * p.price + p.fee));
  const pending = sum(plan.filter((t) => t.status === 'Pendent').map((t) => t.amount));
  return { invested, pending, free: Math.max(0, cap - invested - pending) };
}

const fmt = (n: number) => n.toLocaleString('ca-ES', { maximumFractionDigits: 2 });
const dmy = (d: string) => d.split('-').reverse().join('/');
/** Catalan "de" with elision before a vowel or h: "d'Anthropic", "de Nvidia". */
export const de = (name: string) => (/^[aeiouàèéíòóúh]/i.test(name) ? `d'${name}` : `de ${name}`);

export function alerts(input: {
  accounts: Account[]; purchases: Purchase[]; prices: Price[]; plan: PlanTranche[]; config: Config; today: string;
}): Alert[] {
  const { accounts, purchases, prices, plan, config, today } = input;
  const out: Alert[] = [];
  const pos = positions(purchases, prices);

  for (const p of pos) {
    if (!p.price) out.push({ kind: 'preu', message: `No hi ha preu ${de(p.company)} (${p.ticker}).` });
    else if (daysBetween(p.price.asOf, today) > STALE_DAYS) out.push({ kind: 'antic', message: `El preu ${de(p.company)} és del ${dmy(p.price.asOf)}: té més de ${STALE_DAYS} dies.` });
    if (p.weight !== null && p.weight > config.rules.maxWeight)
      out.push({ kind: 'pes', message: `${p.company} pesa un ${fmt(p.weight)} % de les accions (màxim ${config.rules.maxWeight} %).` });
  }

  const themes = pos.map((p) => config.themes[p.ticker]);
  if (pos.length > 1 && themes[0] && themes.every((t) => t === themes[0]))
    out.push({ kind: 'tema', message: `Totes les posicions són del mateix tema: ${themes[0]}.` });

  const invested = sum(pos.map((p) => p.invested));
  const cap = stockCap(config);
  if (invested > cap)
    out.push({ kind: 'pressupost', message: `Has posat ${fmt(invested)} € en accions, per sobre del sostre de ${fmt(cap)} €.` });

  const pending = sum(plan.filter((t) => t.status === 'Pendent').map((t) => t.amount + config.rules.fee));
  const cash = sum(accounts.filter((a) => a.type === 'accions').map((a) => a.cash));
  if (pending > cash)
    out.push({ kind: 'efectiu', message: `El pla pendent (${fmt(pending)} € amb comissions) supera l'efectiu disponible (${fmt(cash)} €).` });

  for (const a of accounts)
    if (daysBetween(a.asOf, today) > STALE_DAYS) out.push({ kind: 'antic', message: `Les dades ${de(a.name)} són del ${dmy(a.asOf)}: tenen més de ${STALE_DAYS} dies.` });

  return out;
}

// ---- Time series ----

export interface SeriesPoint { d: string; v: number }

/** Known EUR prices per ticker, oldest first: trades, daily closes and the current price, which always wins today. */
function priceLog(purchases: Purchase[], movements: Movement[], prices: Price[], history: HistoryPoint[], today: string) {
  const log = new Map<string, { d: string; eur: number }[]>();
  const add = (t: string, d: string, eur: number | undefined) => { if (eur) (log.get(t) ?? log.set(t, []).get(t)!).push({ d, eur }); };
  for (const p of purchases) add(p.ticker, p.date, p.price);
  for (const m of movements) if (isSale(m)) add(m.ticker, m.date, m.price);
  for (const h of history) add(h.ticker, h.d, h.eur);
  for (const p of prices) add(p.ticker, p.asOf, p.priceEur);
  for (const l of log.values()) l.sort((a, b) => a.d.localeCompare(b.d));
  const current = new Map(prices.map((p) => [p.ticker, p.priceEur]));
  return (t: string, d: string) => {
    if (d >= today && current.has(t)) return current.get(t);
    let eur: number | undefined;
    for (const o of log.get(t) ?? []) if (o.d <= d) eur = o.eur; else break;
    return eur;
  };
}

/** Every date with a known price or a movement from the first purchase to today. */
function seriesDays(purchases: Purchase[], movements: Movement[], prices: Price[], history: HistoryPoint[], today: string) {
  const first = purchases.map((p) => p.date).sort()[0];
  if (!first) return [];
  const days = new Set([...purchases.map((p) => p.date), ...movements.filter((m) => m.type !== 'aportacio').map((m) => m.date), ...history.map((h) => h.d), ...prices.map((p) => p.asOf), today]);
  return [...days].filter((d) => d >= first && d <= today).sort();
}

/**
 * Net worth over time = today's net worth minus what the shares earned since each day: market moves and dividends.
 * Contributions, purchases and sales never count as gains: a share bought after day d is valued at its purchase price
 * on d, and a share sold since then stops moving at its sale price.
 * Funds and crypto have no history yet, so they stay flat at today's value.
 */
export function netWorthSeries(accounts: Account[], purchases: Purchase[], prices: Price[], history: HistoryPoint[], today: string, movements: Movement[] = []): SeriesPoint[] {
  const { open, closed } = matchSales(purchases, movements);
  const now = netWorth(accounts, open, prices);
  const at = priceLog(purchases, movements, prices, history, today);
  const current = new Map(prices.map((p) => [p.ticker, p.priceEur]));
  return seriesDays(purchases, movements, prices, history, today).map((d) => {
    const ref = (p: Purchase) => (p.date > d ? p.price : at(p.ticker, d) ?? p.price);
    let earned = 0;
    for (const p of open) {
      const nowP = current.get(p.ticker);
      if (nowP !== undefined) earned += p.shares * (nowP - ref(p)); // unpriced positions count as 0 today, so they move nothing
    }
    for (const l of closed) if (l.sale.date > d) earned += l.shares * (l.sale.price - ref(l.purchase));
    for (const m of movements) if (isDividend(m) && m.date > d) earned += dividendNet(m);
    return { d, v: now - earned };
  });
}

/**
 * Return on all the money put in shares up to each day, in %: (value held + sales + dividends) / (shares × price + fees) − 1.
 * Selling doesn't make it jump. Positions without a price are left out, as in totals().
 */
export function performanceSeries(purchases: Purchase[], prices: Price[], history: HistoryPoint[], today: string, movements: Movement[] = []): SeriesPoint[] {
  const { open, closed } = matchSales(purchases, movements);
  const at = priceLog(purchases, movements, prices, history, today);
  const priced = open.filter((p) => prices.some((x) => x.ticker === p.ticker));
  return seriesDays(purchases, movements, prices, history, today).map((d) => {
    let value = 0, invested = 0;
    for (const p of priced) if (p.date <= d) { value += p.shares * (at(p.ticker, d) ?? p.price); invested += purchaseCost(p); }
    for (const l of closed) {
      if (l.purchase.date > d) continue;
      value += l.sale.date <= d ? (saleProceeds(l.sale) * l.shares) / l.sale.shares : l.shares * (at(l.purchase.ticker, d) ?? l.purchase.price);
      invested += l.cost;
    }
    for (const m of movements) if (isDividend(m) && m.date <= d) value += dividendNet(m);
    return { d, v: invested ? (value / invested - 1) * 100 : 0 };
  });
}

/** Points of the last `days` days (null = all), starting at the last point on or before the cut so the change is exact. */
export function periodSlice(series: SeriesPoint[], today: string, days: number | null): SeriesPoint[] {
  if (days === null || !series.length) return series;
  const cut = new Date(Date.parse(today + 'T00:00:00Z') - days * 86_400_000).toISOString().slice(0, 10);
  let start = 0;
  series.forEach((p, i) => { if (p.d <= cut) start = i; });
  return series.slice(start);
}

/** Daily EUR closes of one ticker plus its current price, oldest first. */
export function tickerSeries(ticker: string, history: HistoryPoint[], prices: Price[]): SeriesPoint[] {
  const byDay = new Map<string, number>();
  for (const h of history) if (h.ticker === ticker && h.eur) byDay.set(h.d, h.eur);
  const p = prices.find((x) => x.ticker === ticker);
  if (p) byDay.set(p.asOf, p.priceEur);
  return [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => ({ d, v }));
}

/** Change from the last point on or before `days` ago (or the first point) to the last point. null with fewer than 2 points. */
export function changeOver(series: SeriesPoint[], today: string, days: number) {
  const s = periodSlice(series, today, days);
  if (s.length < 2) return null;
  const from = s[0]!, to = s.at(-1)!;
  return { from, to, pct: (to.v / from.v - 1) * 100 };
}

// ---- Purchases ----

/**
 * What recording a purchase changes: the account loses its cost (shares × price + fee), so net worth doesn't count it
 * twice, and the plan tranche (if any) is done. Throws without changing anything if the account or tranche is unknown.
 */
export function applyPurchase(accounts: Account[], plan: PlanTranche[], purchase: Purchase) {
  const accountId = purchase.accountId ?? DEFAULT_ACCOUNT;
  const account = accounts.find((a) => a.id === accountId);
  if (!account) throw new Error(`Unknown account '${accountId}'.`);
  let tranche: PlanTranche | undefined;
  if (purchase.planId) {
    tranche = plan.find((t) => t.id === purchase.planId);
    if (!tranche) throw new Error(`Unknown plan tranche '${purchase.planId}'. Nothing was recorded.`);
  }
  const cost = purchase.shares * purchase.price + purchase.fee;
  const cashAfter = Math.round((account.cash - cost) * 100) / 100;
  return { account: { ...account, cash: cashAfter }, tranche: tranche && { ...tranche, status: 'Fet' as const }, cost, cashAfter };
}

// ---- New capital simulator ----

export interface Allocation { ticker: string; amount: number; fee: number; valueAfter: number; weightAfter: number }

/**
 * Splits new capital across the chosen tickers following the user's rules, filling the smallest positions first:
 * - no position may end above rules.maxWeight % of all shares (positions already above it get nothing);
 * - no ticker gets more than rules.capPct % of the new capital;
 * - every operation is at least rules.minTranche € and pays rules.fee.
 * What can't be placed under those rules is returned as `left`. A simulation of the rules, not advice.
 */
export function simulateCapital(values: Record<string, number>, tickers: string[], capital: number, rules: Config['rules']) {
  const cap = (rules.capPct / 100) * capital;
  let chosen = tickers.filter((t, i) => tickers.indexOf(t) === i);
  let alloc: Record<string, number> = {};
  for (let round = 0; round < tickers.length + 1; round++) {
    alloc = Object.fromEntries(chosen.map((t) => [t, 0]));
    const step = Math.max(1, capital / 2000);
    let left = capital;
    while (left >= step) {
      const after = (t: string) => (values[t] ?? 0) + Math.max(0, alloc[t]! - rules.fee);
      const total = Object.keys(values).reduce((s, t) => s + (values[t] ?? 0), 0) + chosen.reduce((s, t) => s + Math.max(0, alloc[t]! - rules.fee), 0);
      const ok = chosen.filter((t) => alloc[t]! + step <= cap + 1e-9 && (after(t) + step) / (total + step) * 100 <= rules.maxWeight + 1e-9);
      if (!ok.length) break;
      const t = ok.reduce((a, b) => (after(b) < after(a) ? b : a));
      alloc[t]! += step;
      left -= step;
    }
    const tooSmall = chosen.filter((t) => alloc[t]! > 0 && alloc[t]! < rules.minTranche);
    chosen = chosen.filter((t) => alloc[t]! >= rules.minTranche);
    if (!tooSmall.length) break; // stable: every operation is big enough
  }
  const placed = chosen.filter((t) => alloc[t]! > 0);
  const total = Object.keys(values).reduce((s, t) => s + (values[t] ?? 0), 0) + placed.reduce((s, t) => s + alloc[t]! - rules.fee, 0);
  const allocations: Allocation[] = placed.map((t) => {
    const amount = Math.floor(alloc[t]! * 100) / 100;
    const valueAfter = (values[t] ?? 0) + amount - rules.fee;
    return { ticker: t, amount, fee: rules.fee, valueAfter, weightAfter: (valueAfter / total) * 100 };
  });
  return { allocations, left: Math.round((capital - allocations.reduce((s, a) => s + a.amount, 0)) * 100) / 100 };
}
