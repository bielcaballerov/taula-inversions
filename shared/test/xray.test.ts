import { describe, expect, it } from 'vitest';
import { Fund, xray, type Holding, type Profile } from '../src/index';

const h = (name: string, type: Holding['type'], value: number, ticker?: string): Holding => ({ id: name, name, type, accountId: 'a', value, invested: null, priced: true, ...(ticker && { ticker }) });
const fund = (item: string, over: object = {}) => Fund.parse({ item, asOf: '2026-11-30', source: 's', ter: 0.2, companies: [], sectors: [], countries: [], ...over });
const list = [h('Microsoft', 'accions', 100, 'MSFT'), h('World', 'fons', 1000), h('Emergents', 'fons', 500), h('Bitcoin', 'cripto', 400), h('Broker', 'efectiu', 999)];
const world = fund('World', { companies: [{ name: 'Microsoft Corp', ticker: 'MSFT', pct: 5 }, { name: 'Apple', pct: 4 }], sectors: [{ sector: 'tecnologia', pct: 30 }, { sector: 'salut', pct: 70 }], countries: [{ country: 'US', pct: 70 }] });
const em = fund('Emergents', { ter: null, companies: [{ name: 'TSMC', ticker: 'TSM', pct: 10 }, { name: 'Àpple', pct: 1 }] });
const profiles: Profile[] = [{ ticker: 'MSFT', sector: 'tecnologia', country: 'US', asOf: '2026-11-30', source: 's' }];

describe('xray', () => {
  const x = xray(list, [world, em], profiles);
  it('adds shares and funds per company over everything invested, cash apart', () => {
    expect(x.total).toBe(2000);
    expect(x.companies.map((c) => [c.name, c.direct, c.through])).toEqual([['Microsoft', 100, 50], ['TSMC', 0, 50], ['Apple', 0, 45]]);
    expect(x.companies[0]!.share).toBeCloseTo(7.5, 9);
    expect(x.overlap.map((c) => c.ticker)).toEqual(['MSFT']);
  });
  it('sectors and countries keep what is not known apart, and leave crypto out', () => {
    expect(x.sectors.base).toBe(1600);
    expect(x.sectors.items.map((s) => [s.id, s.value])).toEqual([['salut', 700], ['tecnologia', 400]]);
    expect(x.sectors.unknown).toBe(500);
    expect(x.countries.unknown).toBe(800);
  });
  it('costs use only the funds whose fee is known', () => {
    expect(x.costs.year).toBeCloseTo(2, 9);
    expect(x.costs.ter).toBeCloseTo(0.2, 9);
    expect(x.costs.items.find((c) => c.name === 'Emergents')!.year).toBeNull();
  });
  it('coverage, shared part of two funds, and what is missing', () => {
    expect(x.coverage).toBeCloseTo((1000 * 9 + 500 * 11) / 1500, 9);
    expect(x.pairs).toEqual([{ a: 'World', b: 'Emergents', pct: 1 }]);
    expect(x.missing).toEqual(['Bitcoin']);
  });
  it('works with nothing saved or nothing owned', () => {
    expect(xray(list, [], [])).toMatchObject({ coverage: 0, overlap: [], noProfile: ['MSFT'], costs: { year: 0, ter: null } });
    expect(xray([], [], []).companies).toEqual([]);
  });
});

it('a fund cannot add up to more than 100 % nor repeat a company', () => {
  expect(() => fund('X', { countries: [{ country: 'US', pct: 70 }, { country: 'JP', pct: 40 }] })).toThrow();
  expect(() => fund('X', { companies: [{ name: 'A', ticker: 'A', pct: 1 }, { name: 'A', ticker: 'A', pct: 1 }] })).toThrow();
});
