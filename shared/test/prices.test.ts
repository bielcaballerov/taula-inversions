import { describe, expect, it } from 'vitest';
import { fetchFinnhubPrices, makeBackup, parseBackup, planPriceUpdate, usMarketOpen, type Price } from '../src/index';

const nvda: Price = { ticker: 'NVDA', company: 'Nvidia', priceEur: 140, asOf: '2026-12-08', source: 'x' };

describe('planPriceUpdate', () => {
  it('updates newer prices, keeps newer stored ones, always records history', () => {
    const r = planPriceUpdate([nvda], new Map([['ANT', 'Anthropic']]), [
      { ticker: 'NVDA', priceEur: 150, asOf: '2026-12-09', source: 'y' },
      { ticker: 'ANT', priceEur: 110, asOf: '2026-12-09', source: 'y', fx: 0.9 },
      { ticker: 'ZZZ', priceEur: 1, asOf: '2026-12-09', source: 'y' },
    ]);
    expect(r.updated).toEqual(['NVDA', 'ANT']);
    expect(r.rows.find((x) => x.ticker === 'ANT')?.company).toBe('Anthropic');
    expect(r.skipped.map((s) => s.ticker)).toEqual(['ZZZ']);
    expect(r.history).toHaveLength(2);

    const old = planPriceUpdate([{ ...nvda, asOf: '2026-12-10' }], new Map(), [{ ticker: 'NVDA', priceEur: 150, asOf: '2026-12-09', source: 'y' }]);
    expect(old.rows).toHaveLength(0);
    expect(old.history).toHaveLength(1);
  });
});

const res = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

describe('fetchFinnhubPrices', () => {
  const t = Date.UTC(2026, 11, 8, 21, 0) / 1000; // 22:00 in Madrid, 8 Dec
  const fake = (quotes: Record<string, unknown>, status = 200) => async (url: string) =>
    url.includes('frankfurter') ? res(200, { rates: { EUR: 0.9 } }) : res(status, quotes[new URL(url).searchParams.get('symbol')!] ?? { c: 0, t: 0 });

  it('converts to euros with the ECB rate and reports symbols Finnhub lacks', async () => {
    const r = await fetchFinnhubPrices(['NVDA', 'XYZ'], 'k', fake({ NVDA: { c: 155.555, t } }));
    expect(r.prices).toEqual([{ ticker: 'NVDA', priceUsd: 155.56, priceEur: 140, fx: 0.9, asOf: '2026-12-08', source: expect.any(String) }]);
    expect(r.missing).toEqual(['XYZ']);
  });

  it('fails clearly on a bad key or the rate limit', async () => {
    await expect(fetchFinnhubPrices(['NVDA'], 'bad', fake({}, 401))).rejects.toThrow('key');
    await expect(fetchFinnhubPrices(['NVDA'], 'k', fake({}, 429))).rejects.toThrow('limit');
  });
});

describe('backup', () => {
  it('round-trips and rejects invalid files whole', () => {
    const file = JSON.stringify(makeBackup({ prices: [nvda] }, '2026-12-09T10:00:00Z'));
    expect(parseBackup(file)).toEqual({ ok: true, data: { prices: [nvda] }, count: 1 });
    expect(parseBackup('nope').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'other', version: 1, data: {} })).ok).toBe(false);
    const bad = JSON.parse(file); bad.data.prices.push({ ...nvda, priceEur: -1 });
    expect(parseBackup(JSON.stringify(bad)).ok).toBe(false);
    const unknown = JSON.parse(file); unknown.data.secrets = [];
    expect(parseBackup(JSON.stringify(unknown)).ok).toBe(false);
  });
});

describe('usMarketOpen', () => {
  it('follows New York hours, including the daylight-saving shift', () => {
    expect(usMarketOpen(new Date('2026-12-10T14:29:00Z'))).toBe(false); // Thu 9:29 EST
    expect(usMarketOpen(new Date('2026-12-10T14:30:00Z'))).toBe(true);  // 9:30 EST = 15:30 Madrid
    expect(usMarketOpen(new Date('2026-12-10T20:59:00Z'))).toBe(true);
    expect(usMarketOpen(new Date('2026-12-10T21:00:00Z'))).toBe(false); // 16:00 EST
    expect(usMarketOpen(new Date('2026-12-12T16:00:00Z'))).toBe(false); // Saturday
    expect(usMarketOpen(new Date('2026-07-09T13:30:00Z'))).toBe(true);  // 9:30 EDT
  });
});

it('a backup only holds stored collections, so it can always be restored', () => {
  const screenData = { prices: [nvda], owned: [{ id: 'computed by the app' }] } as never;
  const r = parseBackup(JSON.stringify(makeBackup(screenData, '2026-12-09')));
  expect(r).toMatchObject({ ok: true, count: 1 });
});
