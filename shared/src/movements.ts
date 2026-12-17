import { DEFAULT_ACCOUNT } from './calc';
import type { Account, Dividend, Movement, PlanTranche, Purchase, Sale } from './schemas';

const EPS = 1e-6; // fractions of a share come with six decimals at most
const cents = (n: number) => Math.round(n * 100) / 100;
const accountOf = (x: { accountId?: string }) => x.accountId ?? DEFAULT_ACCOUNT;

export const isSale = (m: Movement): m is Sale => m.type === 'venda';
export const isDividend = (m: Movement): m is Dividend => m.type === 'dividend';
export const purchaseCost = (p: Purchase) => p.shares * p.price + p.fee;
export const saleProceeds = (s: Sale) => s.shares * s.price - s.fee;
export const dividendNet = (d: Dividend) => d.gross - d.taxForeign - d.taxSpain;

/** Part of a purchase that was sold. `cost` carries its share of the purchase fee. */
export interface ClosedLot { purchase: Purchase; sale: Sale; shares: number; cost: number }
export interface Realized { sale: Sale; lots: ClosedLot[]; cost: number; proceeds: number; gain: number; pct: number | null }

/**
 * Matches each sale with the oldest shares of the same company in the same account (FIFO).
 * `open` are the purchases still held, with shares and fee reduced: give them to positions(), holdings(), netWorth()...
 */
export function matchSales(purchases: Purchase[], movements: Movement[]) {
  const lots = [...purchases].sort((a, b) => a.date.localeCompare(b.date)).map((purchase) => ({ purchase, left: purchase.shares }));
  const realized: Realized[] = [];
  for (const sale of movements.filter(isSale).sort((a, b) => a.date.localeCompare(b.date))) {
    let need = sale.shares;
    const used: ClosedLot[] = [];
    for (const lot of lots) {
      const p = lot.purchase;
      if (need <= EPS) break;
      if (lot.left <= EPS || p.ticker !== sale.ticker || accountOf(p) !== accountOf(sale) || p.date > sale.date) continue;
      const shares = Math.min(lot.left, need);
      lot.left -= shares;
      need -= shares;
      used.push({ purchase: p, sale, shares, cost: (purchaseCost(p) * shares) / p.shares });
    }
    const cost = used.reduce((s, l) => s + l.cost, 0), proceeds = saleProceeds(sale);
    realized.push({ sale, lots: used, cost, proceeds, gain: proceeds - cost, pct: cost > 0 ? ((proceeds - cost) / cost) * 100 : null });
  }
  const open = lots.filter((l) => l.left > EPS).map(({ purchase: p, left }) => (left === p.shares ? p : { ...p, shares: left, fee: (p.fee * left) / p.shares }));
  return { open, realized, closed: realized.flatMap((r) => r.lots) };
}

export const openLots = (purchases: Purchase[], movements: Movement[]) => matchSales(purchases, movements).open;

/** Shares that can be sold on `date` without leaving any later sale short. */
export function sellable(purchases: Purchase[], movements: Movement[], ticker: string, accountId: string, date: string) {
  const mine = (x: { ticker: string; accountId?: string }) => x.ticker === ticker && accountOf(x) === accountId;
  const changes = [...purchases.filter(mine).map((p) => ({ d: p.date, n: p.shares })), ...movements.filter(isSale).filter(mine).map((s) => ({ d: s.date, n: -s.shares }))];
  const heldOn = (d: string) => changes.reduce((s, c) => (c.d <= d ? s + c.n : s), 0);
  const least = Math.min(heldOn(date), ...changes.filter((c) => c.d > date).map((c) => heldOn(c.d)));
  return least > EPS ? Math.round(least * 1e8) / 1e8 : 0;
}

/** Change in the cash of the account. */
export const cashChange = (m: Movement) => (isSale(m) ? saleProceeds(m) : isDividend(m) ? dividendNet(m) : m.fromCash ? -m.amount : 0);

function changeAccount(account: Account, m: Movement, sign: 1 | -1): Account {
  const next = { ...account, cash: cents(account.cash + sign * cashChange(m)) };
  if (m.type === 'aportacio')
    next.items = account.items.map((i) => (i.name === m.item ? { ...i, value: cents(i.value + sign * m.amount), invested: i.invested === null ? null : cents(i.invested + sign * m.amount) } : i));
  return next;
}

/**
 * What recording a movement changes. `account` is null when the movement is marked as already included in the figures of
 * the account (applied: false). Throws without changing anything if it can't be recorded.
 */
export function applyMovement(accounts: Account[], purchases: Purchase[], movements: Movement[], m: Movement) {
  const account = accounts.find((a) => a.id === m.accountId);
  if (!account) throw new Error(`Unknown account '${m.accountId}'.`);
  if (movements.some((x) => x.id === m.id)) throw new Error(`Movement '${m.id}' already exists. Nothing was recorded.`);
  if (isSale(m)) {
    const max = sellable(purchases, movements, m.ticker, m.accountId, m.date);
    if (m.shares > max + EPS) throw new Error(`Not enough shares: only ${max} ${m.ticker} can be sold from '${m.accountId}' on ${m.date}. Nothing was recorded.`);
  }
  if (m.type === 'aportacio' && !account.items.some((i) => i.name === m.item))
    throw new Error(`Unknown item '${m.item}' in account '${m.accountId}'. Items: ${account.items.map((i) => i.name).join(', ') || 'none'}. Nothing was recorded.`);
  const next = m.applied ? changeAccount(account, m, 1) : null;
  return { account: next, cashAfter: (next ?? account).cash };
}

/** Account as it was before the movement, or null when it never changed (or is gone). */
export function undoMovement(accounts: Account[], m: Movement) {
  const account = accounts.find((a) => a.id === m.accountId);
  return account && m.applied ? changeAccount(account, m, -1) : null;
}

/** Deleting a purchase gives its cost back to the cash and reopens its tranche. Throws if a sale needs those shares. */
export function undoPurchase(accounts: Account[], plan: PlanTranche[], purchases: Purchase[], movements: Movement[], p: Purchase) {
  const rest = purchases.filter((x) => x.id !== p.id);
  const sold = (list: Purchase[]) => matchSales(list, movements).closed.reduce((s, l) => s + l.shares, 0);
  if (sold(rest) < sold(purchases) - EPS) throw new Error('Those shares were sold: delete the sale first.');
  const account = accounts.find((a) => a.id === accountOf(p));
  const tranche = plan.find((t) => t.id === p.planId && t.status === 'Fet');
  return { account: account && p.applied !== false ? { ...account, cash: cents(account.cash + purchaseCost(p)) } : null, tranche: tranche ? { ...tranche, status: 'Pendent' as const } : null };
}

// ---- Money flow ----

/** Every month from the first key to the last one, both included. */
export function monthRange(keys: string[]): string[] {
  const sorted = [...keys].sort(), last = sorted.at(-1), out: string[] = [];
  if (!last) return out;
  for (let [y, m] = sorted[0]!.split('-').map(Number) as [number, number]; ; m === 12 ? (y++, (m = 1)) : m++) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push(k);
    if (k >= last) return out;
  }
}

export interface MonthFlow { month: string; buys: number; contributions: number; sales: number; dividends: number; put: number; back: number }
/** Money put in (purchases with fees, contributions) and money back (sales after fees, net dividends) of each month up to today. */
export function monthlyFlow(purchases: Purchase[], movements: Movement[], today: string, maxMonths = 12): MonthFlow[] {
  const months = monthRange([...purchases, ...movements].map((x) => x.date.slice(0, 7)).concat(today.slice(0, 7)));
  if (!purchases.length && !movements.length) return [];
  return months.slice(-maxMonths).map((month) => {
    const here = <T extends { date: string }>(list: T[]) => list.filter((x) => x.date.startsWith(month));
    const moves = here(movements), add = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
    const buys = add(here(purchases).map(purchaseCost)), contributions = add(moves.map((m) => (m.type === 'aportacio' ? m.amount : 0)));
    const sales = add(moves.filter(isSale).map(saleProceeds)), dividends = add(moves.filter(isDividend).map(dividendNet));
    return { month, buys, contributions, sales, dividends, put: buys + contributions, back: sales + dividends };
  });
}
