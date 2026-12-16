import { describe, expect, it } from 'vitest';
import { Movement, accountHolding, expectedDividends, fetchPayouts, sharesBefore, unrecordedDividends, yearlyPerShare, type Payouts, type Purchase } from '../src/index';

const today = '2026-12-16';
const buy = (date: string, shares: number, over: Partial<Purchase> = {}): Purchase => ({ id: date, date, ticker: 'AAA', company: 'A', shares, price: 1, fee: 0, ...over });
const sell = (date: string, shares: number) => Movement.parse({ id: 's', type: 'venda', date, accountId: 'tr', ticker: 'AAA', company: 'A', shares, price: 1, fee: 0, applied: true });
const got = (date: string) => Movement.parse({ id: 'd' + date, type: 'dividend', date, accountId: 'tr', ticker: 'AAA', company: 'A', gross: 1, taxForeign: 0, taxSpain: 0, applied: true });
const pays = (...items: [string, string | null, number][]): Payouts => ({ ticker: 'AAA', fetched: today, source: 's', currency: 'USD', eurRate: 0.5, items: items.map(([ex, pay, amount]) => ({ ex, pay, amount })) });
const quarters = pays(['2026-02-10', '2026-03-10', 1], ['2026-05-10', '2026-06-10', 1], ['2026-08-10', '2026-09-10', 1], ['2026-11-10', '2026-12-10', 1.2]);

describe('expectedDividends', () => {
  it('repeats the last 12 months as an estimate', () => {
    const e = expectedDividends([quarters], [buy('2026-12-01', 10)], [], today);
    expect(e.map((x) => [x.ex, x.pay, x.gross, x.estimate])).toEqual([['2027-02-10', '2027-03-10', 5, true], ['2027-05-10', '2027-06-10', 5, true], ['2027-08-10', '2027-09-10', 5, true], ['2027-11-10', '2027-12-10', 6, true]]);
  });
  it('an announced dividend takes the place of its estimate', () => {
    const p = { ...quarters, items: [...quarters.items, { ex: '2027-02-12', pay: '2027-03-12', amount: 2 }] };
    const e = expectedDividends([p], [buy('2026-12-01', 10)], [], today);
    expect(e).toHaveLength(4);
    expect(e[0]).toMatchObject({ ex: '2027-02-12', gross: 10, estimate: false });
  });
  it('past the ex-dividend day, what counts is what was held then', () => {
    const p = pays(['2026-12-10', '2026-12-30', 1]);
    expect(expectedDividends([p], [buy('2026-12-10', 10)], [], today).filter((x) => !x.estimate)).toEqual([]); // bought on the ex day: no dividend
    const e = expectedDividends([p], [buy('2026-12-09', 10)], [sell('2026-12-11', 4)], today);
    expect(e[0]).toMatchObject({ pay: '2026-12-30', shares: 10, estimate: false });
    expect(e.filter((x) => x.estimate)).toEqual([]); // next year's payment falls outside the 12 months
  });
  it('says nothing for shares already sold, companies that stopped paying or one-off payments', () => {
    expect(expectedDividends([quarters], [buy('2026-12-01', 10)], [sell('2026-12-02', 10)], today)).toEqual([]);
    expect(expectedDividends([pays(['2025-06-01', '2025-07-01', 1])], [buy('2026-12-01', 10)], [], today)).toEqual([]);
    const special = { ...quarters, items: [...quarters.items, { ex: '2026-11-20', pay: null, amount: 15 }] };
    expect(expectedDividends([special], [buy('2026-12-01', 10)], [], today)).toHaveLength(4);
  });
  it('uses the ex-dividend day when the payment day is unknown', () => {
    expect(expectedDividends([pays(['2027-01-05', null, 1])], [buy('2026-12-01', 2)], [], today)[0]).toMatchObject({ pay: '2027-01-05', payKnown: false, gross: 1 });
  });
});

it('sharesBefore counts purchases and sales before the ex-dividend day only', () => {
  expect(sharesBefore([buy('2026-01-01', 5), buy('2026-02-01', 5)], [sell('2026-01-15', 2)], 'AAA', '2026-02-01')).toBe(3);
});

describe('unrecordedDividends', () => {
  it('lists paid dividends nobody recorded, once each', () => {
    const all = unrecordedDividends([quarters], [buy('2026-05-01', 10)], [], today);
    expect(all.map((x) => x.pay)).toEqual(['2026-06-10', '2026-09-10', '2026-12-10']); // nothing was held in February
    expect(unrecordedDividends([quarters], [buy('2026-05-01', 10)], [got('2026-06-12'), got('2026-12-10')], today).map((x) => x.pay)).toEqual(['2026-09-10']);
  });
});

it('yearly total per share and main account', () => {
  expect(yearlyPerShare(quarters, today)).toBeCloseTo(2.1, 9);
  expect(accountHolding([buy('2026-01-01', 1), buy('2026-01-02', 5, { accountId: 'b' })], 'AAA')).toBe('b');
});

describe('fetchPayouts', () => {
  const res = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const fake = (av: (u: URL) => unknown) => async (url: string) => (url.includes('frankfurter') ? res({ rates: { EUR: 0.9 } }) : res(av(new URL(url))));
  const row = (ex: string, pay: string, amount: string) => ({ ex_dividend_date: ex, payment_date: pay, declaration_date: 'None', amount });

  it('reads past and announced dividends, oldest first', async () => {
    const [p] = await fetchPayouts(['IBM'], 'k', today, fake(() => ({ symbol: 'IBM', data: [row('2027-02-10', 'None', '1.69'), row('2026-11-10', '2026-12-10', '1.69'), row('1999-01-01', '1999-02-01', '1')] })), 0);
    expect(p).toMatchObject({ ticker: 'IBM', currency: 'USD', eurRate: 0.9, items: [{ ex: '2026-11-10', pay: '2026-12-10', amount: 1.69 }, { ex: '2027-02-10', pay: null, amount: 1.69 }] });
  });
  it('keeps what it has when the daily limit is reached', async () => {
    const limit = { Information: 'We have detected your API key as SECRET and our standard API rate limit is 25 requests per day. Please subscribe to any of the premium plans' };
    const e = await fetchPayouts(['A', 'B'], 'k', today, fake((u) => (u.searchParams.get('symbol') === 'A' ? { data: [] } : limit)), 0).catch((x) => x);
    expect(e.message).toBe('limit');
    expect(e.payouts).toHaveLength(1);
  });
  it('tells a rejected key', async () => {
    await expect(fetchPayouts(['A'], 'k', today, fake(() => ({ Information: 'The **demo** API key is for demo purposes only.' })), 0)).rejects.toThrow('key');
  });
});
