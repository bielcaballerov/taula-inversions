import { beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { MemoryStore, seed, seedToCollections, writeCollections, type Seed } from '@inversions/shared';
import { ops } from '../src/ops';
import { createServer } from '../src/server';

const today = () => '2026-12-09';
let store: MemoryStore;
let o: ReturnType<typeof ops>;

const news = (over: Record<string, unknown> = {}) => ({
  date: '2026-12-08', ticker: 'MSFT', company: 'Microsoft', scope: 'cartera' as const, title: 'Resultats',
  impact: 'incert' as const, rumor: false, source: 'Reuters', url: 'https://example.com/a', ...over,
});

beforeEach(async () => {
  store = new MemoryStore();
  await writeCollections(store, seedToCollections(seed as Seed, today()));
  o = ops(store, today);
});

describe('tools', () => {
  it('get_portfolio returns data and computed values', async () => {
    const p = await o.get_portfolio();
    expect(p.computed.netWorth).toBeCloseTo(5177, 2);
    expect(p.computed.positions).toHaveLength(3);
    expect(p.computed.goal.monthsAtCurrentContributions).toBe(Math.ceil((100_000 - p.computed.netWorth) / 350));
    expect(p.accounts.find((a) => a.id === 'fons')!.daysOld).toBe(56);
    await o.update_prices({ prices: [{ ticker: 'MSFT', priceEur: 150, asOf: '2026-12-09', source: 's' }, { ticker: 'MSFT', priceEur: 160, asOf: '2026-11-05', source: 's' }] });
    const h = (await o.get_portfolio()).historySummary.find((x) => x.ticker === 'MSFT')!;
    expect(h).toEqual({ ticker: 'MSFT', points: 2, firstDate: '2026-11-05', lastDate: '2026-12-09', closeAboutMonthAgo: { d: '2026-11-05', eur: 160 } });
  });

  it('record_purchase marks the plan tranche as done', async () => {
    const r = await o.record_purchase({ date: '2026-12-09', ticker: 'ASML', company: 'ASML', shares: 2.5, price: 138.8, fee: 1, planId: 'asml-2' });
    expect(r.recorded.accountId).toBe('tr');
    expect(r.cashAfter).toBeCloseTo(600 - (2.5 * 138.8 + 1), 2);
    expect((await store.list('accounts')).find((a) => a.id === 'tr')!.cash).toBe(r.cashAfter);
    await expect(o.record_purchase({ id: r.recorded.id, date: '2026-12-09', ticker: 'ASML', company: 'ASML', shares: 1, price: 1, fee: 1 })).rejects.toThrow(/already exists/);
    expect((await store.list('plan')).find((t) => t.id === 'asml-2')!.status).toBe('Fet');
    expect(await store.list('purchases')).toHaveLength(4);
  });

  it('record_purchase with an unknown tranche records nothing', async () => {
    await expect(o.record_purchase({ date: '2026-12-09', ticker: 'X', company: 'X', shares: 1, price: 1, fee: 1, planId: 'nope' })).rejects.toThrow();
    expect(await store.list('purchases')).toHaveLength(3);
  });

  it('update_prices updates price and history without duplicating days, and never goes back in time', async () => {
    await o.update_prices({ prices: [{ ticker: 'MSFT', priceEur: 150, asOf: '2026-12-09', source: 'Nasdaq' }] });
    await o.update_prices({ prices: [{ ticker: 'MSFT', priceEur: 151, asOf: '2026-12-09', source: 'Nasdaq' }] });
    const r = await o.update_prices({ prices: [{ ticker: 'MSFT', priceEur: 120, asOf: '2026-12-01', source: 'Nasdaq' }, { ticker: 'ZZZ', priceEur: 1, asOf: '2026-12-09', source: 'x' }] });
    const nvda = (await store.list('prices')).find((p) => p.ticker === 'MSFT')!;
    expect(nvda.priceEur).toBe(151);
    expect(nvda.company).toBe('Microsoft');
    expect(r.skipped.map((s) => s.ticker)).toEqual(['MSFT', 'ZZZ']);
    expect((await store.list('history')).filter((h) => h.ticker === 'MSFT').map((h) => h.d).sort()).toEqual(['2026-12-01', '2026-12-09']);
  });

  it('update_account changes only what is given', async () => {
    await o.update_account({ id: 'bitcoin', items: [{ name: 'ETP de bitcoin', invested: null, value: 500 }], asOf: '2026-12-09' });
    const btc = (await store.list('accounts')).find((a) => a.id === 'bitcoin')!;
    expect(btc.items[0]!.value).toBe(500);
    expect(btc.cash).toBe(0);
    await expect(o.update_account({ id: 'nope', asOf: '2026-12-09' })).rejects.toThrow();
  });

  it('add_news skips duplicates by URL and by date + title', async () => {
    const r = await o.add_news({ news: [news(), news({ url: 'https://example.com/b' }), news({ title: 'Altres', url: 'https://example.com/a' }), news({ title: 'Nova', url: 'https://example.com/c' })] });
    expect(r).toEqual({ added: 2, duplicates: 2 });
  });

  it('add_opportunities skips followed and recently suggested', async () => {
    const opp = { date: '2026-12-09', company: 'C', size: 'mitjana', sector: 's', what: 'w', why: 'y', watchFor: 'f', risk: 'r', url: 'https://example.com' };
    const r = await o.add_opportunities({ opportunities: [{ ...opp, ticker: 'KO' }, { ...opp, ticker: 'NEW' }, { ...opp, ticker: 'NEW' }] });
    expect(r.added).toEqual(['NEW']);
    expect(r.skippedAlreadySuggestedOrFollowed).toEqual(['KO', 'NEW']);
  });

  it('set_events replaces the next 30 days, drops past, keeps later', async () => {
    const cfg = (await store.list('config'))[0]!;
    await store.put('config', [{ ...cfg, events: [...cfg.events, { date: '2026-12-01', label: 'passat' }, { date: '2027-03-01', label: 'lluny' }] }]);
    const r = await o.set_events({ events: [{ date: '2026-12-15', label: 'desbloqueig' }, { date: '2026-12-01', label: 'vell' }] });
    const labels = (await store.list('config'))[0]!.events.map((e) => e.label);
    expect(labels).toEqual(['desbloqueig', 'lluny']);
    expect(r.removedPast).toBe(1);
  });

  it('discard_company moves from watchlist to discarded; follow_company brings it back', async () => {
    await o.discard_company({ ticker: 'JNJ', reason: 'massa cara', comebackIf: 'PER < 20' });
    expect((await store.list('watch')).some((w) => w.ticker === 'JNJ')).toBe(false);
    expect((await store.list('discarded'))[0]!.date).toBe('2026-12-09');
    await expect(o.discard_company({ ticker: 'JNJ', reason: 'r', comebackIf: 'c' })).rejects.toThrow();
    const f = await o.follow_company({ ticker: 'JNJ', company: 'Johnson & Johnson' });
    expect(f.removedFromDiscarded).toBe(true);
    expect((await o.follow_company({ ticker: 'JNJ', company: 'Johnson & Johnson' })).alreadyFollowed).toBe(true);
  });

  it('follow_company on a followed ticker fixes its name and keeps addedAt', async () => {
    await o.follow_company({ ticker: 'KO', company: 'Coca-Cola', why: 'Malalties autoimmunes' });
    const w = (await store.list('watch')).find((x) => x.ticker === 'KO')!;
    expect(w).toMatchObject({ company: 'Coca-Cola', why: 'Malalties autoimmunes', addedAt: '2026-12-09' });
  });

  it('discard_company refuses owned companies and ones with pending tranches', async () => {
    await o.follow_company({ ticker: 'MSFT', company: 'Microsoft' });
    await expect(o.discard_company({ ticker: 'MSFT', reason: 'r', comebackIf: 'c' })).rejects.toThrow(/owned/);
    await o.update_plan({ id: 'x', ticker: 'KO', company: 'Coca-Cola', tranche: '1 de 2', amount: 100, condition: 'c', status: 'Pendent' });
    await expect(o.discard_company({ ticker: 'KO', reason: 'r', comebackIf: 'c' })).rejects.toThrow(/pending/);
    expect((await store.list('discarded'))).toHaveLength(0);
  });

  it('cleanup deletes only old items and reports them', async () => {
    await o.add_news({ news: [news({ date: '2026-11-20', url: 'https://example.com/old' }), news({ url: 'https://example.com/new', title: 'Nova' })] });
    const r = await o.cleanup({ newsDays: 14, oppDays: 30 });
    expect(r.removedNews).toEqual([{ date: '2026-11-20', title: 'Resultats' }]);
    expect(await store.list('news')).toHaveLength(1);
  });

  it('update_plan creates and updates', async () => {
    const t = { id: 'x-1', ticker: 'MSFT', company: 'Microsoft', tranche: '1 de 2', amount: 100, condition: 'cap', status: 'Pendent' as const };
    expect((await o.update_plan(t)).created).toBe(true);
    expect((await o.update_plan({ ...t, status: 'Descartat' })).created).toBe(false);
  });
});

describe('MCP protocol', () => {
  const connect = async () => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await createServer(store, today).connect(a);
    const client = new Client({ name: 'test', version: '0' });
    await client.connect(b);
    return client;
  };

  it('lists all tools with the right annotations', async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['add_news', 'add_opportunities', 'cleanup', 'discard_company', 'follow_company', 'get_portfolio',
      'record_purchase', 'save_analysis', 'set_events', 'update_account', 'update_plan', 'update_prices']);
    const by = Object.fromEntries(tools.map((t) => [t.name, t.annotations]));
    expect(by.cleanup?.destructiveHint).toBe(true);
    expect(by.discard_company?.destructiveHint).toBe(true);
    expect(by.get_portfolio?.readOnlyHint).toBe(true);
    expect(by.add_news?.destructiveHint).toBe(false);
  });

  it('calls a tool and returns JSON', async () => {
    const r = await (await connect()).callTool({ name: 'get_portfolio', arguments: {} });
    expect(JSON.parse((r.content as { text: string }[])[0]!.text).computed.netWorth).toBeCloseTo(5177, 2);
  });

  it('rejects input outside the data model and writes nothing', async () => {
    const r = await (await connect()).callTool({ name: 'add_news', arguments: { news: [news({ url: 'not a url' })] } });
    expect(r.isError).toBe(true);
    const long = await (await connect()).callTool({ name: 'add_news', arguments: { news: [news({ title: 'x'.repeat(2001) })] } });
    expect(long.isError).toBe(true);
    expect(await store.list('news')).toHaveLength(0);
  });

  it('turns thrown errors into tool errors', async () => {
    const r = await (await connect()).callTool({ name: 'discard_company', arguments: { ticker: 'NOPE', reason: 'r', comebackIf: 'c' } });
    expect(r.isError).toBe(true);
  });
});
