import { describe, expect, it } from 'vitest';
import {
  Movement, applyMovement, applyPurchase, dividendNet, makeBackup, matchSales, monthRange, monthlyFlow, netWorth, netWorthSeries, openLots,
  parseBackup, performanceSeries, positions, sellable, undoMovement, undoPurchase, type Account, type Price, type Purchase,
} from '../src/index';

const buy = (id: string, date: string, shares: number, price: number, fee = 1, over: Partial<Purchase> = {}): Purchase => ({ id, date, ticker: 'AAA', company: 'A', shares, price, fee, ...over });
const sell = (id: string, date: string, shares: number, price: number, fee = 1, accountId = 'tr') => Movement.parse({ id, type: 'venda', date, accountId, ticker: 'AAA', company: 'A', shares, price, fee, applied: true });
const div = (date: string, gross: number, taxForeign = 0, taxSpain = 0) => Movement.parse({ id: 'd' + date, type: 'dividend', date, accountId: 'tr', ticker: 'AAA', company: 'A', gross, taxForeign, taxSpain, applied: true });
const put = (amount: number, fromCash = false, applied = true) => Movement.parse({ id: 'c', type: 'aportacio', date: '2026-03-01', accountId: 'fons', item: 'World', amount, fromCash, applied });
const tr: Account = { id: 'tr', name: 'TR', type: 'accions', cash: 100, monthly: 0, asOf: '2026-01-01', items: [] };
const fons: Account = { id: 'fons', name: 'Fons', type: 'fons', cash: 50, monthly: 0, asOf: '2026-01-01', items: [{ name: 'World', invested: 200, value: 220 }, { name: 'BTC', invested: null, value: 10 }] };
const price = (eur: number, asOf: string): Price => ({ ticker: 'AAA', company: 'A', priceEur: eur, asOf, source: 's' });

describe('matchSales', () => {
  const buys = [buy('2', '2026-02-01', 10, 20, 2), buy('1', '2026-01-01', 10, 10, 1)];

  it('sells the oldest shares first and splits fees', () => {
    const { open, realized } = matchSales(buys, [sell('s', '2026-03-01', 15, 30, 1)]);
    expect(realized[0]!.lots.map((l) => [l.purchase.id, l.shares])).toEqual([['1', 10], ['2', 5]]);
    expect(realized[0]!.cost).toBeCloseTo(101 + 101, 9); // 10×10+1, and half of 10×20+2
    expect(realized[0]!.gain).toBeCloseTo(449 - 202, 9);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ id: '2', shares: 5, fee: 1 });
    expect(positions(open, [])[0]!.invested).toBeCloseTo(101, 9);
  });

  it('closed cost plus open cost is everything paid', () => {
    const { open, closed } = matchSales(buys, [sell('a', '2026-02-10', 3.3, 30), sell('b', '2026-03-01', 9.123456, 30)]);
    expect(closed.reduce((s, l) => s + l.cost, 0) + positions(open, [])[0]!.invested).toBeCloseTo(101 + 202, 9);
  });

  it('never uses shares bought later or held in another account', () => {
    expect(matchSales(buys, [sell('s', '2026-01-15', 12, 30)]).closed.map((l) => l.purchase.id)).toEqual(['1']);
    expect(matchSales(buys, [sell('s', '2026-03-01', 5, 30, 1, 'other')]).closed).toEqual([]);
  });

  it('selling everything leaves no position, even with fractions', () => {
    expect(openLots([buy('1', '2026-01-01', 0.1, 10), buy('2', '2026-01-02', 0.2, 10)], [sell('s', '2026-02-01', 0.3, 10)])).toEqual([]);
  });
});

describe('sellable', () => {
  const buys = [buy('1', '2026-01-01', 10, 10), buy('2', '2026-03-01', 10, 10)];
  it('depends on the date and respects later sales', () => {
    expect(sellable(buys, [], 'AAA', 'tr', '2025-12-31')).toBe(0);
    expect(sellable(buys, [], 'AAA', 'tr', '2026-02-01')).toBe(10);
    expect(sellable(buys, [sell('s', '2026-04-01', 5, 1)], 'AAA', 'tr', '2026-02-01')).toBe(10);
    expect(sellable(buys, [sell('s', '2026-02-15', 8, 1)], 'AAA', 'tr', '2026-02-01')).toBe(2);
    expect(sellable(buys, [sell('s', '2026-04-01', 5, 1)], 'AAA', 'tr', '2026-05-01')).toBe(15);
    expect(sellable(buys, [], 'AAA', 'other', '2026-05-01')).toBe(0);
  });
});

describe('applyMovement and undo', () => {
  const buys = [buy('1', '2026-01-01', 10, 10)], accounts = [tr, fons];

  it('a sale and a dividend add their net amount to the cash', () => {
    expect(applyMovement(accounts, buys, [], sell('s', '2026-02-01', 4, 20)).cashAfter).toBe(179);
    expect(applyMovement(accounts, buys, [], div('2026-02-01', 10, 1.5, 1.62)).cashAfter).toBe(106.88);
  });

  it('refuses to sell more than held, unknown accounts, repeated ids and unknown funds', () => {
    expect(() => applyMovement(accounts, buys, [], sell('s', '2026-02-01', 11, 20))).toThrow(/Not enough shares/);
    expect(() => applyMovement(accounts, buys, [], sell('s', '2026-02-01', 1, 20, 1, 'nope'))).toThrow(/Unknown account/);
    expect(() => applyMovement(accounts, buys, [sell('s', '2026-02-01', 1, 1)], sell('s', '2026-02-01', 1, 1))).toThrow(/already exists/);
    expect(() => applyMovement([{ ...fons, items: [] }], [], [], put(10))).toThrow(/Unknown item/);
  });

  it('a contribution raises value and cost alike, so it is never a gain', () => {
    const { account } = applyMovement(accounts, [], [], put(30));
    expect(account!.items[0]).toEqual({ name: 'World', invested: 230, value: 250 });
    expect(account!.items[1]).toEqual(fons.items[1]);
    expect(account!.cash).toBe(50);
    expect(applyMovement(accounts, [], [], put(30, true)).account!.cash).toBe(20);
  });

  it('changes nothing in the account when it was already included', () => {
    expect(applyMovement(accounts, [], [], put(30, false, false)).account).toBeNull();
    expect(undoMovement(accounts, put(30, false, false))).toBeNull();
  });

  it('undo gives the account back as it was', () => {
    for (const m of [sell('s', '2026-02-01', 3.3, 20.17), div('2026-02-01', 10, 1.5, 1.62), put(30.33, true)]) {
      const after = applyMovement(accounts, buys, [], m).account!;
      expect(undoMovement([after], m)).toEqual(accounts.find((a) => a.id === after.id));
    }
  });

  it('undoing a purchase refunds it and reopens its tranche, unless it was sold', () => {
    const p = buy('p', '2026-02-01', 2, 10, 1, { planId: 't' });
    const plan = [{ id: 't', ticker: 'AAA', company: 'A', tranche: '1', amount: 20, condition: '', status: 'Pendent' as const }];
    const done = applyPurchase([tr], plan, p);
    const undone = undoPurchase([done.account], [done.tranche!], [...buys, p], [], p);
    expect(undone.account).toEqual(tr);
    expect(undone.tranche!.status).toBe('Pendent');
    expect(() => undoPurchase([tr], [], buys, [sell('s', '2026-02-01', 1, 1)], buys[0]!)).toThrow(/delete the sale/);
  });

  it('rejects a dividend with more tax than income', () => {
    expect(() => div('2026-02-01', 1, 1, 1)).toThrow();
  });
});

describe('series with sales and dividends', () => {
  const buys = [buy('1', '2026-01-01', 10, 10, 0)];
  const history = [{ ticker: 'AAA', d: '2026-01-10', eur: 12 }, { ticker: 'AAA', d: '2026-03-01', eur: 8 }];
  const prices = [price(8, '2026-03-01')];
  const moves = [sell('s', '2026-02-01', 10, 15, 0), div('2026-01-20', 5)];

  it('a closed position keeps its return after the sale, whatever the price does', () => {
    const s = performanceSeries(buys, prices, history, '2026-03-02', moves);
    const on = (d: string) => s.find((p) => p.d === d)!.v;
    expect(on('2026-01-10')).toBeCloseTo(20, 9);
    expect(on('2026-02-01')).toBeCloseTo(55, 9); // 150 + 5 over 100
    expect(on('2026-03-02')).toBeCloseTo(55, 9);
  });

  it('net worth ends at today and moves only with what was earned', () => {
    const accounts = [{ ...tr, cash: 155 }];
    const s = netWorthSeries(accounts, buys, prices, history, '2026-03-02', moves);
    expect(s.at(-1)!.v).toBe(netWorth(accounts, openLots(buys, moves), prices));
    expect(s[0]!.v).toBeCloseTo(100, 9);
    expect(s.find((p) => p.d === '2026-01-10')!.v).toBeCloseTo(120, 9);
  });

  it('selling at the market price does not move the return beyond the fee', () => {
    const two = [buy('1', '2026-01-01', 10, 10, 0)];
    const s = performanceSeries(two, [price(12, '2026-02-01')], [{ ticker: 'AAA', d: '2026-01-31', eur: 12 }], '2026-02-01', [sell('s', '2026-02-01', 5, 12, 1)]);
    expect(s.find((p) => p.d === '2026-01-31')!.v).toBeCloseTo(20, 9);
    expect(s.at(-1)!.v).toBeCloseTo(19, 9);
  });
});

describe('money flow', () => {
  it('adds up each month and keeps the empty ones', () => {
    const f = monthlyFlow([buy('1', '2025-12-05', 1, 100)], [sell('s', '2026-02-01', 1, 120), div('2026-02-03', 10, 1, 1), put(30)], '2026-03-02');
    expect(f.map((m) => [m.month, m.put, m.back])).toEqual([['2025-12', 101, 0], ['2026-01', 0, 0], ['2026-02', 0, 127], ['2026-03', 30, 0]]);
    expect(monthlyFlow([], [], '2026-03-02')).toEqual([]);
  });
  it('crosses years', () => { expect(monthRange(['2026-01', '2025-11'])).toEqual(['2025-11', '2025-12', '2026-01']); });
});

it('movements survive a backup', () => {
  const movements = [sell('s', '2026-02-01', 1, 10), div('2026-02-02', 5, 1), put(10)];
  const r = parseBackup(JSON.stringify(makeBackup({ movements }, '2026-03-01')));
  expect(r.ok && r.data.movements).toEqual(movements);
  expect(dividendNet(movements[1] as never)).toBe(4);
});
