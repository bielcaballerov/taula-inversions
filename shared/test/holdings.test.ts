import { describe, expect, it } from 'vitest';
import { groupHoldings, holdings, monthlyPurchases, totals, type Account, type PlanTranche, type Price, type Purchase } from '../src/index';

const accounts: Account[] = [
  { id: 'tr', name: 'Broker', type: 'accions', cash: 100, monthly: 0, asOf: '2026-01-10', items: [] },
  { id: 'f', name: 'Fons', type: 'fons', cash: 0, monthly: 50, asOf: '2026-01-10', items: [{ name: 'World', invested: 400, value: 500 }] },
  { id: 'c', name: 'Cripto', type: 'cripto', cash: 0, monthly: 0, asOf: '2026-01-10', items: [{ name: 'BTC', invested: null, value: 90 }] },
];
const buy = (id: string, ticker: string, date: string, shares: number, price: number, fee = 1): Purchase => ({ id, ticker, company: ticker, date, shares, price, fee, accountId: 'tr' });
const purchases = [buy('1', 'AAA', '2025-11-05', 10, 20), buy('2', 'AAA', '2025-11-20', 1, 30), buy('3', 'BBB', '2026-01-02', 5, 10)];
const prices: Price[] = [{ ticker: 'AAA', company: 'AAA', priceEur: 25, asOf: '2026-01-10', source: 'x' }];

describe('holdings', () => {
  const list = holdings(accounts, purchases, prices);
  it('lists shares, funds, crypto and cash, biggest first', () => {
    expect(list.map((h) => [h.name, h.value])).toEqual([['World', 500], ['AAA', 275], ['Broker', 100], ['BTC', 90], ['BBB', 0]]);
  });
  it('filters by account', () => {
    expect(holdings(accounts, purchases, prices, 'f').map((h) => h.name)).toEqual(['World']);
  });
  it('leaves unknown costs and missing prices out of the gain', () => {
    const t = totals(list);
    expect(t.value).toBe(965);
    expect(t.invested).toBe(632); // 400 + (200+1) + (30+1)
    expect(t.gain).toBe(143);
    expect(t.pct).toBeCloseTo(22.627, 2);
    expect(t.unknown.map((h) => h.name)).toEqual(['BTC', 'BBB']);
  });
  it('has no percentage when nothing has a known cost', () => {
    expect(totals(holdings(accounts, [], [], 'c')).pct).toBeNull();
  });
  it('groups with shares that add up to 100 %', () => {
    const g = groupHoldings(list, (h) => h.type);
    expect(g.map((x) => x.id)).toEqual(['fons', 'accions', 'efectiu', 'cripto']);
    expect(g.reduce((s, x) => s + x.share, 0)).toBeCloseTo(100);
  });
});

describe('monthlyPurchases', () => {
  const tr = (id: string, fromDate: string | undefined, status: PlanTranche['status'] = 'Pendent'): PlanTranche => ({ id, ticker: 'AAA', company: 'AAA', tranche: id, amount: 70, condition: '', status, ...(fromDate && { fromDate }) });
  it('adds fees, keeps empty months and crosses the year', () => {
    const m = monthlyPurchases(purchases, [tr('a', '2026-03-01'), tr('b', undefined), tr('c', '2026-02-01', 'Fet')], '2026-01-10');
    expect(m.map((x) => [x.month, x.total])).toEqual([['2025-11', 232], ['2025-12', 0], ['2026-01', 51], ['2026-02', 0], ['2026-03', 70]]);
    expect(m.at(-1)!.parts[0]!.pending).toBe(true);
  });
  it('moves overdue tranches to the current month', () => {
    expect(monthlyPurchases([], [tr('a', '2025-12-01')], '2026-01-10')).toEqual([{ month: '2026-01', total: 70, parts: [{ ticker: 'AAA', amount: 70, pending: true }] }]);
  });
  it('is empty without purchases or dated tranches', () => expect(monthlyPurchases([], [], '2026-01-10')).toEqual([]));
  it('always keeps the current month in the window', () => {
    const m = monthlyPurchases([buy('1', 'AAA', '2024-01-05', 1, 1)], [tr('a', '2027-12-01')], '2026-01-10', 6);
    expect(m).toHaveLength(6);
    expect(m.map((x) => x.month)).toContain('2026-01');
  });
});
