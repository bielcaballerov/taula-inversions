import { describe, expect, it } from 'vitest';
import { Movement, addMonths, savingsTax, taxCsv, taxSales, taxYears, type Purchase } from '../src/index';

let n = 0;
const buy = (date: string, shares: number, price: number, accountId?: string): Purchase => ({ id: `p${n++}`, date, ticker: 'AAA', company: 'A', shares, price, fee: 0, ...(accountId && { accountId }) });
const sell = (date: string, shares: number, price: number, accountId = 'tr') => Movement.parse({ id: `s${n++}`, type: 'venda', date, accountId, ticker: 'AAA', company: 'A', shares, price, fee: 0, applied: true });
const div = (date: string, gross: number, taxForeign = 0, taxSpain = 0) => Movement.parse({ id: `d${n++}`, type: 'dividend', date, accountId: 'tr', ticker: 'AAA', company: 'A', gross, taxForeign, taxSpain, applied: true });

it('scale of the savings base', () => {
  expect(savingsTax(1000)).toBeCloseTo(190, 9);
  expect(savingsTax(6000)).toBeCloseTo(1140, 9);
  expect(savingsTax(400_000)).toBeCloseTo(1140 + 9240 + 34_500 + 27_000 + 30_000, 6);
  expect(savingsTax(-5)).toBe(0);
});
it('addMonths stays inside the month', () => {
  expect([addMonths('2026-12-31', 2), addMonths('2026-04-30', -2), addMonths('2026-01-15', -2)]).toEqual(['2027-02-28', '2026-02-28', '2025-11-15']);
});

describe('taxSales', () => {
  it('one queue for all accounts', () => {
    const [s] = taxSales([buy('2025-01-01', 10, 10, 'b'), buy('2025-06-01', 10, 20, 'tr')], [sell('2026-06-01', 10, 30)]);
    expect(s).toMatchObject({ cost: 100, gain: 200, deferred: 0, counts: 200, watchUntil: null });
  });
  it('defers a loss when buying back within two months, and uses it when those shares are sold', () => {
    const p = [buy('2025-01-01', 10, 20), buy('2026-07-31', 4, 12)];
    const [a, b] = taxSales(p, [sell('2026-06-01', 10, 10), sell('2027-01-10', 4, 15)]);
    expect(a).toMatchObject({ gain: -100, deferred: 40, counts: -60, watchUntil: '2026-08-01' });
    expect(b!.released).toBeCloseTo(40, 9);
    expect(b!.counts).toBeCloseTo(12 - 40, 9);
  });
  it('two months and a day is already free', () => {
    expect(taxSales([buy('2025-01-01', 10, 20), buy('2026-08-02', 10, 12)], [sell('2026-06-01', 10, 10)])[0]!.deferred).toBe(0);
  });
  it('shares bought in the two months before and still held also count', () => {
    expect(taxSales([buy('2025-01-01', 10, 20), buy('2026-05-01', 5, 12)], [sell('2026-06-01', 10, 10)])[0]!.deferred).toBeCloseTo(50, 9);
  });
  it('selling part of a single recent purchase is not buying back', () => {
    expect(taxSales([buy('2026-05-01', 10, 20)], [sell('2026-06-01', 5, 10)])[0]).toMatchObject({ gain: -50, deferred: 0 });
  });
  it('the same new shares cannot defer two losses', () => {
    const s = taxSales([buy('2025-01-01', 10, 20), buy('2026-06-20', 5, 12)], [sell('2026-06-01', 5, 10), sell('2026-06-02', 5, 10)]);
    expect(s.map((x) => x.deferred)).toEqual([50, 0]);
  });
  it('no loss is ever lost or counted twice', () => {
    const p = [buy('2025-01-01', 10, 20), buy('2026-06-20', 8, 12), buy('2026-09-01', 8, 9)];
    const s = taxSales(p, [sell('2026-06-01', 10, 10), sell('2026-08-15', 8, 8), sell('2027-03-01', 8, 8)]);
    expect(s.reduce((t, x) => t + x.counts, 0)).toBeCloseTo(s.reduce((t, x) => t + x.gain, 0), 9);
  });
});

describe('taxYears', () => {
  it('offsets 25 % of the dividends with the loss and carries the rest', () => {
    const [b, a] = taxYears([buy('2024-01-01', 10, 20), buy('2024-01-01', 10, 20)], [sell('2025-06-01', 10, 10), div('2025-03-01', 100), sell('2026-06-01', 10, 25)], 2026);
    expect(a).toMatchObject({ year: 2025, gains: -100, offsetDividends: 25, base: 75, carry: [{ year: 2025, amount: 75 }] });
    expect(b).toMatchObject({ year: 2026, gains: 50, offsetGains: 50, base: 0, tax: 0, carry: [{ year: 2025, amount: 25 }] });
  });
  it('losses expire after four years', () => {
    const y = taxYears([buy('2020-01-01', 10, 20)], [sell('2021-06-01', 10, 10)], 2026);
    expect(y.find((x) => x.year === 2025)!.carry).toHaveLength(1);
    expect(y.find((x) => x.year === 2026)!.carry).toEqual([]);
  });
  it('foreign tax is credited up to 15 % and never above the Spanish tax on it', () => {
    const [y] = taxYears([], [div('2026-03-01', 100, 30, 13)], 2026);
    expect(y).toMatchObject({ base: 100, tax: 19, foreignCredit: 15 });
    expect(y!.result).toBeCloseTo(-9, 9);
  });
  it('a year with nothing', () => expect(taxYears([], [], 2026)).toMatchObject([{ year: 2026, base: 0, result: 0, carry: [] }]));
  it('CSV adds up and never starts a cell with a formula', () => {
    const p = { ...buy('2025-01-01', 10, 10), company: '=HACK()' };
    const m = { ...sell('2026-06-01', 10, 12), company: '=HACK()' } as Movement;
    const rows = taxCsv(taxYears([p], [m], 2026)[0]!).split('\r\n');
    expect(rows[1]).toBe(`Venda;"'=HACK()";"AAA";2025-01-01;2026-06-01;10;100,00;120,00;20,00;0,00;;;`);
  });
});
