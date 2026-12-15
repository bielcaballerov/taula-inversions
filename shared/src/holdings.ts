import { DEFAULT_ACCOUNT, positions } from './calc';
import type { Account, AccountType, PlanTranche, Price, Purchase } from './schemas';

/** One line of the portfolio: a share position, a fund, a crypto product or the cash of an account. */
export interface Holding {
  id: string;
  name: string;
  type: AccountType | 'efectiu';
  accountId: string;
  value: number;
  /** null when the cost is unknown: it is then left out of every gain */
  invested: number | null;
  /** false when there is no price yet; `value` is 0 and no gain is computed */
  priced: boolean;
  ticker?: string;
  shares?: number;
  price?: number;
}

/** Everything owned, biggest first. Shares of one company held in two accounts are two lines only when filtering by account. */
export function holdings(accounts: Account[], purchases: Purchase[], prices: Price[], accountId?: string): Holding[] {
  const accs = accountId ? accounts.filter((a) => a.id === accountId) : accounts;
  const out: Holding[] = positions(purchases, prices, accountId).map((p) => ({
    id: p.ticker, name: p.company, type: 'accions', accountId: accountId ?? purchases.find((x) => x.ticker === p.ticker)?.accountId ?? DEFAULT_ACCOUNT,
    value: p.value ?? 0, invested: p.invested, priced: p.price !== null, ticker: p.ticker, shares: p.shares, ...(p.price && { price: p.price.priceEur }),
  }));
  for (const a of accs) {
    for (const i of a.items) out.push({ id: `${a.id}/${i.name}`, name: i.name, type: a.type, accountId: a.id, value: i.value, invested: i.invested, priced: true });
    if (a.cash !== 0) out.push({ id: `${a.id}/cash`, name: a.name, type: 'efectiu', accountId: a.id, value: a.cash, invested: null, priced: true });
  }
  return out.sort((x, y) => y.value - x.value);
}

/** Gain only over holdings whose cost and price are both known, so an unknown cost never shows up as profit. */
export function totals(list: Holding[]) {
  const known = list.filter((h) => h.priced && h.invested !== null);
  const invested = known.reduce((s, h) => s + h.invested!, 0);
  const gain = known.reduce((s, h) => s + h.value, 0) - invested;
  return {
    value: list.reduce((s, h) => s + h.value, 0), invested, gain, pct: invested > 0 ? (gain / invested) * 100 : null,
    /** Investments (not cash) left out of the gain */
    unknown: list.filter((h) => h.type !== 'efectiu' && (!h.priced || h.invested === null)),
  };
}

export interface Group { id: string; value: number; share: number; items: Holding[] }
/** Holdings added up by any key, biggest first, with their % of the total. */
export function groupHoldings(list: Holding[], key: (h: Holding) => string): Group[] {
  const total = list.reduce((s, h) => s + h.value, 0);
  const map = new Map<string, Holding[]>();
  for (const h of list) map.set(key(h), [...(map.get(key(h)) ?? []), h]);
  return [...map].map(([id, items]) => {
    const value = items.reduce((s, h) => s + h.value, 0);
    return { id, items, value, share: total > 0 ? (value / total) * 100 : 0 };
  }).sort((a, b) => b.value - a.value);
}

export interface MonthBar { month: string; parts: { ticker: string; amount: number; pending: boolean }[]; total: number }
/** Money put in shares per month (fees included) plus the dated pending tranches. Every month in between is there, even empty. */
export function monthlyPurchases(purchases: Purchase[], plan: PlanTranche[], today: string, maxMonths = 8): MonthBar[] {
  const now = today.slice(0, 7);
  const parts = new Map<string, MonthBar['parts']>();
  const add = (month: string, ticker: string, amount: number, pending: boolean) => {
    const list = parts.get(month) ?? parts.set(month, []).get(month)!;
    const same = list.find((x) => x.ticker === ticker && x.pending === pending);
    if (same) same.amount += amount; else list.push({ ticker, amount, pending });
  };
  for (const p of purchases) add(p.date.slice(0, 7), p.ticker, p.shares * p.price + p.fee, false);
  // An overdue tranche is still money to place from now on, so it counts in the current month.
  for (const t of plan) if (t.status === 'Pendent' && t.fromDate) add(t.fromDate.slice(0, 7) < now ? now : t.fromDate.slice(0, 7), t.ticker, t.amount, true);
  if (!parts.size) return [];
  const keys = [...parts.keys(), now].sort();
  const months: string[] = [];
  for (let [y, m] = keys[0]!.split('-').map(Number) as [number, number]; ; m === 12 ? (y++, (m = 1)) : m++) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    months.push(k);
    if (k >= keys.at(-1)!) break;
  }
  // Too many to draw: keep the window that ends at the last month, without dropping the current one.
  const start = Math.max(0, Math.min(months.length - maxMonths, months.indexOf(now)));
  return months.slice(start, start + maxMonths).map((month) => {
    const list = (parts.get(month) ?? []).sort((a, b) => Number(a.pending) - Number(b.pending) || b.amount - a.amount);
    return { month, parts: list, total: list.reduce((s, x) => s + x.amount, 0) };
  });
}
