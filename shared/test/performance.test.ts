import { describe, expect, it } from 'vitest';
import {
  Movement, SupabaseStore, dailyHistory, fetchCloses, indexSeries, irr, maxDrawdown, monthlyReturns, movingAverage, pricesFromCloses, performanceDays, performanceSlice, sameMoney,
  type Closes, type Price, type Purchase,
} from '../src/index';

const buy = (id: string, date: string, shares: number, price: number, fee = 0): Purchase => ({ id, date, ticker: 'AAA', company: 'A', shares, price, fee });
const sell = (date: string, shares: number, price: number, fee = 0) => Movement.parse({ id: 's' + date, type: 'venda', date, accountId: 'tr', ticker: 'AAA', company: 'A', shares, price, fee, applied: true });
const div = (date: string, gross: number) => Movement.parse({ id: 'd' + date, type: 'dividend', date, accountId: 'tr', ticker: 'AAA', company: 'A', gross, taxForeign: 0, taxSpain: 0, applied: true });
const hist = (o: Record<string, number>) => Object.entries(o).map(([d, eur]) => ({ ticker: 'AAA', d, eur }));
const now = (eur: number, asOf: string): Price[] => [{ ticker: 'AAA', company: 'A', priceEur: eur, asOf, source: 's' }];
const idx = (o: Record<string, number>): Closes => ({ ticker: 'IDX:URTH', fetched: '2026-01-01', source: 's', points: Object.entries(o) });

describe('performanceDays', () => {
  it('time-weighted return ignores how much money was in', () => {
    // +10 %, then a big purchase, then −10 %: 1.1 × 0.9 − 1 = −1 %
    const days = performanceDays([buy('1', '2026-01-01', 1, 100), buy('2', '2026-01-02', 9, 110)], [], now(99, '2026-01-03'), hist({ '2026-01-01': 100, '2026-01-02': 110 }), '2026-01-03');
    expect(days.map((x) => +x.ttwror.toFixed(6))).toEqual([0, 10, -1]);
  });
  it('fees lower it, sales and dividends do not move it', () => {
    const days = performanceDays([buy('1', '2026-01-01', 10, 100, 10)], [sell('2026-01-02', 5, 100), div('2026-01-03', 5)], now(99, '2026-01-03'), hist({ '2026-01-01': 100, '2026-01-02': 100 }), '2026-01-03');
    expect(days[0]!.ttwror).toBeCloseTo((1000 / 1010 - 1) * 100, 9);
    expect(days[1]!.ttwror).toBeCloseTo(days[0]!.ttwror, 9);
    expect(days[2]!.ttwror).toBeCloseTo(days[0]!.ttwror, 9); // 1 € less per share, paid as 1 € of dividend per share
  });
  it('stays flat while nothing is held and starts again with the next purchase', () => {
    const days = performanceDays([buy('1', '2026-01-01', 1, 100), buy('2', '2026-01-04', 1, 50)], [sell('2026-01-02', 1, 120)], now(60, '2026-01-05'), hist({ '2026-01-03': 10 }), '2026-01-05');
    expect(days.map((x) => +x.ttwror.toFixed(6))).toEqual([0, 20, 20, 20, 44]);
  });
  it('leaves out companies without any price, money included', () => {
    expect(performanceDays([{ ...buy('1', '2026-01-01', 1, 100), ticker: 'ZZZ' }], [], now(1, '2026-01-01'), [], '2026-01-02')).toEqual([]);
  });
});

describe('irr', () => {
  it('matches a known yearly rate', () => {
    const r = irr(performanceDays([buy('1', '2024-01-01', 1, 100)], [], now(121, '2025-12-31'), [], '2025-12-31'))!;
    expect(r.period).toBeCloseTo(21, 6);
    expect(r.annual).toBeCloseTo(10, 1);
  });
  it('gives no yearly rate under a year', () => {
    const r = irr(performanceDays([buy('1', '2026-01-01', 1, 100)], [], now(90, '2026-02-01'), [], '2026-02-01'))!;
    expect(r.period).toBeCloseTo(-10, 6);
    expect(r.annual).toBeNull();
  });
  it('weighs the money: buying more before a fall is worse than the time-weighted return', () => {
    const days = performanceDays([buy('1', '2026-01-01', 1, 100), buy('2', '2026-02-01', 9, 110)], [], now(99, '2026-03-01'), hist({ '2026-02-01': 110 }), '2026-03-01');
    expect(irr(days)!.period).toBeLessThan(days.at(-1)!.ttwror);
  });
  it('is null with a single day', () => expect(irr(performanceDays([buy('1', '2026-01-01', 1, 100)], [], now(100, '2026-01-01'), [], '2026-01-01'))).toBeNull());
});

describe('index comparison', () => {
  const days = performanceDays([buy('1', '2026-01-05', 1, 100), buy('2', '2026-01-07', 1, 100)], [], now(100, '2026-01-09'), hist({ '2026-01-05': 100 }), '2026-01-09');
  it('uses the last close on or before each day', () => {
    const s = indexSeries(days, idx({ '2026-01-02': 50, '2026-01-07': 55, '2026-01-08': 60 }));
    expect(s.map((p) => +p.v.toFixed(6))).toEqual([0, 10, 20]);
  });
  it('same money on the same days', () => {
    expect(sameMoney(days, idx({ '2026-01-02': 50, '2026-01-07': 100 }))).toEqual({ value: 300, gain: 100 });
  });
  it('says nothing when the index has no close since the first day', () => {
    expect(indexSeries(days, idx({ '2026-01-02': 50 }))).toEqual([]);
    expect(sameMoney(days, idx({ '2026-01-05': 50 }))).toBeNull();
  });
  it('says nothing when the index does not reach back', () => {
    expect(indexSeries(days, idx({ '2026-01-06': 50 }))).toEqual([]);
    expect(sameMoney(days, idx({ '2026-01-06': 50 }))).toBeNull();
    expect(sameMoney(days, undefined)).toBeNull();
  });
});

describe('drawdown, months and averages', () => {
  const days = performanceDays([buy('1', '2026-01-30', 1, 100)], [], now(130, '2026-02-04'), hist({ '2026-01-30': 100, '2026-01-31': 120, '2026-02-02': 90, '2026-02-03': 96 }), '2026-02-04');
  it('finds the deepest fall and its recovery', () => {
    const m = maxDrawdown(days)!;
    expect(m).toMatchObject({ from: '2026-01-31', to: '2026-02-02', recovered: '2026-02-04' });
    expect(m.pct).toBeCloseTo(-25, 9);
    expect(maxDrawdown(days.slice(0, 4))!.recovered).toBeNull();
    expect(maxDrawdown(days.slice(0, 2))).toBeNull();
  });
  it('monthly returns multiply up to the total', () => {
    const m = monthlyReturns(days.map((x) => ({ d: x.d, v: x.ttwror })));
    expect(m.map((x) => x.month)).toEqual(['2026-01', '2026-02']);
    expect(m.reduce((a, x) => a * (1 + x.pct / 100), 1)).toBeCloseTo(1.3, 9);
  });
  it('a period starts again from zero, with its own falls and its own money', () => {
    const p = performanceSlice(days, '2026-02-04', 2);
    expect(p.map((x) => [x.d, +x.ttwror.toFixed(6), +x.drawdown.toFixed(6)])).toEqual([['2026-02-02', 0, 0], ['2026-02-03', 6.666667, 0], ['2026-02-04', 44.444444, 0]]);
    expect(p[0]!.in).toBe(90);
    expect(irr(p)!.period).toBeCloseTo(44.444444, 5);
    expect(performanceSlice(days, '2026-02-04', null)).toBe(days);
  });
  it('averages', () => {
    expect(movingAverage([1, 2, 3, 4].map((v, i) => ({ d: String(i), v })), 3)).toEqual([{ d: '2', v: 2 }, { d: '3', v: 3 }]);
    expect(movingAverage([{ d: '0', v: 1 }], 3)).toEqual([]);
  });
});

it('real closes win over prices saved during the day, and indexes stay out', () => {
  const merged = dailyHistory(hist({ '2026-01-01': 1, '2026-01-02': 2 }), [{ ...idx({ '2026-01-02': 9, '2026-01-03': 3 }), ticker: 'AAA' }, idx({ '2026-01-02': 7 })]);
  expect(merged.map((h) => [h.ticker, h.d, h.eur])).toEqual([['AAA', '2026-01-01', 1], ['AAA', '2026-01-02', 9], ['AAA', '2026-01-03', 3]]);
});

it('a newer close updates the price; an older one never does', () => {
  const c = [{ ...idx({ '2026-01-03': 3.14159 }), ticker: 'AAA' }, { ...idx({ '2026-01-03': 5 }), ticker: 'BBB' }, idx({ '2026-01-03': 7 })];
  expect(pricesFromCloses(now(1, '2026-01-02'), new Map([['BBB', 'B']]), c).map((p) => [p.ticker, p.company, p.priceEur, p.asOf])).toEqual([['AAA', 'A', 3.14, '2026-01-03'], ['BBB', 'B', 5, '2026-01-03']]);
  expect(pricesFromCloses(now(1, '2026-01-03'), new Map(), c)).toEqual([]);
});

describe('fetchCloses', () => {
  const res = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
  const values = [{ datetime: '2026-12-04', close: '100' }, { datetime: '2026-12-07', close: '200' }, { datetime: '2026-12-08', close: '300' }];
  const fake = (td: (u: URL) => unknown) => async (url: string) => (url.includes('frankfurter') ? res({ rates: { '2026-12-03': { EUR: 0.9 }, '2026-12-07': { EUR: 0.8 } } }) : res(td(new URL(url))));

  it('converts each day with its own rate and drops the unfinished session', async () => {
    const seen: string[] = [];
    const r = await fetchCloses(['AAA', 'IDX:SPY'], 'k', '2026-12-01', '2026-12-08', fake((u) => { seen.push(`${u.searchParams.get('symbol')}:${u.searchParams.get('adjust')}`); return { meta: { currency: 'USD' }, values }; }));
    expect(seen).toEqual(['AAA:splits', 'SPY:all']);
    expect(r.closes[0]).toMatchObject({ ticker: 'AAA', fetched: '2026-12-08', points: [['2026-12-04', 90], ['2026-12-07', 160]] });
  });
  it('reports what the plan does not cover and other currencies', async () => {
    const r = await fetchCloses(['ALO', 'EUR'], 'k', '2026-12-01', '2026-12-08', fake((u) => (u.searchParams.get('symbol') === 'ALO' ? { code: 404, status: 'error' } : { meta: { currency: 'EUR' }, values })));
    expect(r).toEqual({ closes: [], missing: ['ALO', 'EUR'] });
  });
  it('tells a bad key from a used-up limit', async () => {
    await expect(fetchCloses(['A'], 'k', '2026-12-01', '2026-12-08', fake(() => ({ code: 401 })))).rejects.toThrow('key');
    await expect(fetchCloses(['A'], 'k', '2026-12-01', '2026-12-08', fake(() => ({ code: 429 })))).rejects.toThrow('limit');
  });
});

it('reads every row, not only the first thousand', async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => ({ data: { i } }));
  const q = { select: () => q, eq: () => q, order: () => q, range: async (a: number, b: number) => ({ data: rows.slice(a, b + 1), error: null }) };
  expect(await new SupabaseStore({ from: () => q } as never, 'u').list('history')).toHaveLength(2300);
});
