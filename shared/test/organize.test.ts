import { describe, expect, it } from 'vitest';
import { cleanTags, dateReader, filterPortfolio, guessColumns, numberReader, parseCsv, planImport, readRows, readType, undoPurchase, type Account, type Portfolio, type Purchase } from '../src/index';

const today = '2026-12-16';
const acc = (id: string, items: string[] = []): Account => ({ id, name: id, type: items.length ? 'fons' : 'accions', cash: 50, monthly: 0, asOf: today, items: items.map((name) => ({ name, invested: 1, value: 2 })) });
const buy = (ticker: string, accountId?: string): Purchase => ({ id: ticker + accountId, date: '2026-01-01', ticker, company: ticker, shares: 1, price: 10, fee: 0, ...(accountId && { accountId }) });
const p: Portfolio = {
  accounts: [acc('tr'), acc('b'), acc('f', ['World', 'Emergents'])], purchases: [buy('AAA'), buy('BBB', 'b')], plan: [],
  movements: [{ id: 'm', type: 'aportacio', date: today, accountId: 'f', item: 'World', amount: 1, fromCash: false, applied: false }],
  notes: [{ id: 'AAA', tags: ['Llarg'], note: '', updated: today }, { id: 'World', tags: ['llarg'], note: '', updated: today }],
};

describe('filterPortfolio', () => {
  it('no filter gives back the same', () => expect(filterPortfolio(p, { accounts: [], tags: [] })).toBe(p));
  it('by account: purchases without account belong to the default one', () => {
    const r = filterPortfolio(p, { accounts: ['tr'], tags: [] });
    expect([r.accounts.map((a) => [a.id, a.cash]), r.purchases.map((x) => x.ticker), r.movements]).toEqual([[['tr', 50]], ['AAA'], []]);
  });
  it('by tag: any case, shares and funds, no cash', () => {
    const r = filterPortfolio(p, { accounts: [], tags: ['LLARG'] });
    expect(r.purchases.map((x) => x.ticker)).toEqual(['AAA']);
    expect(r.accounts.flatMap((a) => a.items.map((i) => i.name))).toEqual(['World']);
    expect(r.accounts.every((a) => a.cash === 0)).toBe(true);
    expect(r.movements).toHaveLength(1);
  });
});
it('cleanTags', () => expect(cleanTags([' Llarg  termini', 'llarg termini', '', 'IA'])).toEqual(['Llarg termini', 'IA']));

describe('CSV', () => {
  it('separators, quotes and line breaks', () => {
    expect(parseCsv('﻿a;b\r\n"x;1";"di ""hola""\nadeu"\r\n\r\n')).toEqual([['a', 'b'], ['x;1', 'di "hola"\nadeu']]);
    expect(parseCsv('a,b\n"1,5",2')).toEqual([['a', 'b'], ['1,5', '2']]);
  });
  it('numbers in both styles', () => {
    const read = (l: string[]) => l.map(numberReader(l));
    expect(read(['1.234,56', '-12,5 €', ''])).toEqual([1234.56, -12.5, NaN]);
    expect(read(['1,234.56', '$0.5'])).toEqual([1234.56, 0.5]);
    expect(read(['1,234', '12.50'])).toEqual([1234, 12.5]);
    expect(read(['2,691065'])).toEqual([2.691065]);
  });
  it('dates', () => {
    const read = (l: string[]) => l.map(dateReader(l));
    expect(read(['2026-03-04T10:00:00Z', '05/03/2026', '31.12.26', 'x', '31/02/2026'])).toEqual(['2026-03-04', '2026-03-05', '2026-12-31', '', '']);
    expect(read(['03/25/2026', '03/05/2026'])).toEqual(['2026-03-25', '2026-03-05']);
  });
  it('headers and types', () => {
    expect(guessColumns(['Fecha', 'Tipo', 'ISIN', 'Producto', 'Cantidad', 'Precio', 'Comisión', 'Divisa', 'Importe'])).toEqual({ date: 0, type: 1, ticker: 2, company: 3, shares: 4, price: 5, fee: 6, currency: 7, amount: 8 });
    expect(['BUY', 'Venta', 'Dividendo', 'Deposit'].map(readType)).toEqual(['compra', 'venda', 'dividend', null]);
  });
  const rows = parseCsv(['date,type,ticker,shares,price,amount,fee,currency', '2026-03-01,sell,US1,5,20,,1,EUR', '2026-01-01,buy,US1,10,,101,1,EUR', '2026-04-01,dividend,US1,,,2.5,,EUR', '2026-05-01,sell,US1,9,20,,1,EUR', '2026-05-02,buy,US1,1,10,,0,USD', '2026-05-03,deposit,,,,100,,EUR', '2027-01-01,buy,US1,1,1,,0,EUR'].join('\n'));
  const drafts = readRows(rows.slice(1), guessColumns(rows[0]!), today), symbols = { US1: { ticker: 'AAA', company: 'A' } };
  let n = 0;
  const run = (existing: { purchases: Purchase[]; movements: never[] }) => planImport(drafts, symbols, 'tr', existing, () => `c${n++}`);
  it('buys before selling, works out the price from the total, and explains what it leaves out', () => {
    const r = run({ purchases: [], movements: [] });
    expect(r.purchases).toMatchObject([{ ticker: 'AAA', shares: 10, price: 10, fee: 1, applied: false }]);
    expect(r.movements.map((m) => m.type)).toEqual(['venda', 'dividend']);
    expect(r.issues.map((i) => [i.row.line, i.issue])).toEqual([[5, 'accions'], [6, 'divisa'], [7, 'tipus'], [8, 'futur']]);
  });
  it('importing twice adds nothing', () => {
    const a = run({ purchases: [], movements: [] });
    const b = planImport(drafts, symbols, 'tr', a, () => `c${n++}`);
    expect([b.purchases.length, b.movements.length, b.duplicates]).toEqual([0, 0, 3]);
  });
  it('a company without a ticker stays out', () => expect(planImport(drafts, {}, 'tr', { purchases: [], movements: [] }, () => 'x').purchases).toEqual([]));
  it('deleting an imported purchase leaves the cash alone', () => {
    const x = { ...buy('AAA'), applied: false };
    expect(undoPurchase(p.accounts, [], [x], [], x).account).toBeNull();
  });
});
