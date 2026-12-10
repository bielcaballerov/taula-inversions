import { describe, expect, it } from 'vitest';
import seed from '../src/seed.example.json';
import { NewsItem, accountValue, alerts, applyPurchase, changeOver, de, simulateCapital, tickerSeries, goalMonths, netWorth, netWorthSeries, performanceSeries, periodSlice, positions, seedToCollections, writeCollections, MemoryStore, type Seed } from '../src/index';

const today = '2026-12-09';
const c = seedToCollections(seed as Seed, today);
const [accounts, purchases, prices, plan, config] = [c.accounts!, c.purchases!, c.prices!, c.plan!, c.config![0]!];

describe('positions', () => {
  const pos = positions(purchases, prices);
  const nvda = pos.find((p) => p.ticker === 'MSFT')!;

  it('values, invested and P/L', () => {
    expect(nvda.invested).toBeCloseTo(2.5 * 400 + 1, 6); // 1001
    expect(nvda.value).toBeCloseTo(2.5 * 390, 6); // 975
    expect(nvda.pl).toBeCloseTo(nvda.value! - nvda.invested, 9);
    expect(nvda.plPct).toBeCloseTo(-2.597, 2);
  });

  it('weights add up to 100', () => {
    expect(pos.reduce((a, p) => a + p.weight!, 0)).toBeCloseTo(100, 9);
    expect(nvda.weight).toBeCloseTo((975 / (975 + 320 + 192)) * 100, 1);
  });

  it('leaves value null without a price instead of guessing', () => {
    const [p] = positions([{ ...purchases[0]!, ticker: 'XYZ' }], prices);
    expect(p!.value).toBeNull();
    expect(p!.weight).toBeNull();
  });

  it('filters by account', () => {
    expect(positions(purchases, prices, 'other')).toEqual([]);
  });
});

describe('accounts and net worth', () => {
  it('stock account = cash + positions', () => {
    const tr = accounts.find((a) => a.id === 'tr')!;
    const stocks = positions(purchases, prices).reduce((a, p) => a + p.value!, 0);
    expect(accountValue(tr, purchases, prices)).toBeCloseTo(600 + stocks, 9);
  });
  it('fund account = items only (purchases ignored)', () => {
    const f = accounts.find((a) => a.id === 'fons')!;
    expect(accountValue(f, purchases, prices)).toBeCloseTo(2300 + 540, 9);
  });
  it('net worth sums all accounts', () => {
    expect(netWorth(accounts, purchases, prices)).toBeCloseTo(600 + 1487 + 2840 + 250, 2);
  });
});

describe('goalMonths', () => {
  it('ignores returns and rounds up', () => expect(goalMonths(100_000, 7_458, 400)).toBe(232));
  it('null without contributions', () => expect(goalMonths(100, 0, 0)).toBeNull());
  it('0 when reached', () => expect(goalMonths(100, 150, 0)).toBe(0));
});

describe('alerts', () => {
  const kinds = alerts({ accounts, purchases, prices, plan, config, today }).map((a) => a.kind);
  it('flags weight over maxWeight, single theme and stale accounts', () => {
    expect(kinds).toContain('pes'); // MSFT ~66 % > 50 %
    expect(kinds).toContain('tema');
    expect(kinds.filter((k) => k === 'antic')).toHaveLength(2); // funds and bitcoin from 14/10
  });
  it('does not flag budget or cash with the seed data', () => {
    expect(kinds).not.toContain('pressupost'); // ~1,515 € invested ≤ 2,500 € budget
    expect(kinds).not.toContain('efectiu'); // 553 pending ≤ 600 cash
  });
  it('flags pending plan above cash', () => {
    const k = alerts({ accounts: accounts.map((a) => ({ ...a, cash: 0 })), purchases, prices, plan, config, today }).map((a) => a.kind);
    expect(k).toContain('efectiu');
  });
});

describe('seed import', () => {
  it('fills missing fields from the seed itself', () => {
    expect(prices.find((p) => p.ticker === 'GOOGL')!.company).toBe('Alphabet');
    expect(plan.every((t) => t.company !== t.ticker)).toBe(true);
    expect(purchases.every((p) => p.accountId === 'tr')).toBe(true);
    expect(c.watch).toHaveLength(3);
  });
  it('rejects invalid data', () => {
    expect(() => seedToCollections({ ...(seed as Seed), purchases: [{ ticker: 'X', company: 'X' }] }, today)).toThrow();
  });
  it('refuses to overwrite a non-empty store without force', async () => {
    const store = new MemoryStore();
    await writeCollections(store, c);
    expect(await store.list('purchases')).toHaveLength(3);
    await expect(writeCollections(store, c)).rejects.toThrow(/--force/);
    await writeCollections(store, c, { force: true });
    expect(await store.list('config')).toHaveLength(1);
  });
});

describe('series', () => {
  const nw = netWorthSeries(accounts, purchases, prices, [], today);
  it('has a point per known price date, ending today at the current net worth', () => {
    expect(nw.map((p) => p.d)).toEqual(['2026-11-23', '2026-12-02', '2026-12-03', '2026-12-09']);
    expect(nw.at(-1)!.v).toBeCloseTo(netWorth(accounts, purchases, prices), 9);
  });
  it('only market moves change it; purchases do not jump it', () => {
    expect(nw[0]!.v - nw.at(-1)!.v).toBeCloseTo(2.5 * (400 - 390), 6); // MSFT fell after purchase
    expect(nw[1]!.v).toBeCloseTo(nw[2]!.v, 9); // ASML + GOOGL bought on 12-03: no change
  });
  it('uses daily closes from history', () => {
    const s = netWorthSeries(accounts, purchases, prices, [{ ticker: 'MSFT', d: '2026-11-28', eur: 150 }], today);
    const p = s.find((x) => x.d === '2026-11-28')!;
    expect(s.at(-1)!.v - p.v).toBeCloseTo(2.5 * (390 - 150), 6);
  });
  it('performance is value / invested of the shares held that day', () => {
    const perf = performanceSeries(purchases, prices, [], today);
    expect(perf[0]!.v).toBeCloseTo((1000 / 1001 - 1) * 100, 3);
    expect(perf.at(-1)!.v).toBeCloseTo((1487 / 1515 - 1) * 100, 2);
  });
  it('periodSlice starts at the last point on or before the cut', () => {
    expect(periodSlice(nw, today, 7).map((p) => p.d)).toEqual(['2026-12-02', '2026-12-03', '2026-12-09']);
    expect(periodSlice(nw, today, null)).toHaveLength(4);
    expect(periodSlice(nw, today, 365)).toHaveLength(4);
  });
  it('is empty without purchases', () => expect(netWorthSeries(accounts, [], prices, [], today)).toEqual([]));
});

describe('de', () => {
  it('elides before vowels and h', () => {
    expect(de('Alphabet')).toBe("d'Alphabet");
    expect(de('ETP de bitcoin')).toBe("d'ETP de bitcoin");
    expect(de('Microsoft')).toBe('de Microsoft');
  });
});

describe('ticker series', () => {
  const history = [{ ticker: 'MSFT', d: '2026-11-01', eur: 120 }, { ticker: 'MSFT', d: '2026-11-20', eur: 150 }, { ticker: 'GOOGL', d: '2026-11-20', eur: 1 }];
  const s = tickerSeries('MSFT', history, prices);
  it('merges history and the current price', () => expect(s).toEqual([{ d: '2026-11-01', v: 120 }, { d: '2026-11-20', v: 150 }, { d: '2026-12-02', v: 390 }]));
  it('changeOver uses the point on or before the cut', () => {
    expect(changeOver(s, today, 30)!.pct).toBeCloseTo((390 / 120 - 1) * 100, 6); // cut 11-09 -> 11-01
    expect(changeOver(s, today, 7)).toBeNull(); // only the 12-02 point from the cut on
  });
});

describe('links', () => {
  const n = { id: 'n', date: today, ticker: 'X', company: 'X', scope: 'mercat', title: 't', impact: 'incert', rumor: false, source: 's' };
  it('accepts only http(s)', () => {
    expect(NewsItem.safeParse({ ...n, url: 'https://example.com' }).success).toBe(true);
    expect(NewsItem.safeParse({ ...n, url: 'javascript:alert(1)' }).success).toBe(false);
    expect(NewsItem.safeParse({ ...n, url: 'data:text/html,x' }).success).toBe(false);
  });
});

describe('applyPurchase', () => {
  const p = { id: 'x', date: today, ticker: 'ASML', company: 'ASML', shares: 2.5, price: 138.8, fee: 1, planId: 'asml-2' };
  it('subtracts the cost from cash and marks the tranche done', () => {
    const r = applyPurchase(accounts, plan, p);
    expect(r.cost).toBeCloseTo(348, 6);
    expect(r.account.cash).toBe(252);
    expect(r.tranche!.status).toBe('Fet');
  });
  it('throws for unknown account or tranche', () => {
    expect(() => applyPurchase(accounts, plan, { ...p, accountId: 'nope' })).toThrow();
    expect(() => applyPurchase(accounts, plan, { ...p, planId: 'nope' })).toThrow();
  });
});

describe('simulateCapital', () => {
  const rules = { maxWeight: 50, capPct: 50, minTranche: 50, fee: 1 };
  const values = { MSFT: 961.02, ASML: 350, GOOGL: 199.85 };
  const sum = (r: ReturnType<typeof simulateCapital>) => r.allocations.reduce((s, a) => s + a.amount, 0) + r.left;

  it('never gives to a position above the max weight, and respects the rules', () => {
    const r = simulateCapital(values, ['MSFT', 'ASML', 'GOOGL'], 600, rules);
    expect(r.allocations.find((a) => a.ticker === 'MSFT')).toBeUndefined(); // 64 % > 50 %
    for (const a of r.allocations) {
      expect(a.amount).toBeGreaterThanOrEqual(50);
      expect(a.amount).toBeLessThanOrEqual(300 + 1e-6);
      expect(a.weightAfter).toBeLessThanOrEqual(50 + 1e-6);
    }
    expect(sum(r)).toBeCloseTo(600, 2);
  });
  it('fills the smallest position first', () => {
    const r = simulateCapital(values, ['ASML', 'GOOGL'], 150, { ...rules, capPct: 100 });
    expect(r.allocations.map((a) => a.ticker)).toEqual(['GOOGL']);
  });
  it('drops operations below the minimum tranche and returns the rest as left', () => {
    const r = simulateCapital(values, ['ASML', 'GOOGL'], 80, { ...rules, capPct: 50 }); // 40 € max each < 50 € min
    expect(r.allocations).toEqual([]);
    expect(r.left).toBe(80);
  });
  it('caps each ticker at capPct of the new capital', () => {
    const r = simulateCapital({ A: 0, B: 0, C: 0, D: 0 }, ['A', 'B', 'C', 'D'], 1000, { maxWeight: 100, capPct: 25, minTranche: 50, fee: 1 });
    expect(r.allocations.map((a) => a.amount)).toEqual([250, 250, 250, 250]);
  });
});
