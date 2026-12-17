import { z } from 'zod';
import {
  Account, Fund, Profile, Summary, holdings, xray, taxYears, Analysis, CalendarEvent, Contribution, Dividend, DividendFields, NewsItem, Sale, Opportunity, PlanTranche, Price, Purchase,
  DEFAULT_ACCOUNT, accountValue, applyMovement, applyPurchase, INDEXES, dailyHistory, dividendNet, expectedDividends, unrecordedDividends, indexSeries, irr, isDividend, matchSales, maxDrawdown, performanceDays, sameMoney, openLots, planPriceUpdate, alerts, daysBetween, goalMonths, netWorth, positions,
  type DataStore, type Entity, type Kind,
} from '@inversions/shared';

/** Today in the user's time zone (Workers run in UTC). */
export const todayMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);

// ---- Input schemas (built from the shared model, so the MCP rejects anything outside §4) ----

const movementDefaults = { id: Sale.shape.id.optional(), accountId: Sale.shape.accountId.default(DEFAULT_ACCOUNT), applied: z.boolean().default(true) };

export const inputs = {
  record_purchase: Purchase.extend({ id: Purchase.shape.id.optional() }),
  record_sale: Sale.omit({ type: true }).extend(movementDefaults),
  record_dividend: DividendFields.omit({ type: true }).extend({ ...movementDefaults, taxForeign: DividendFields.shape.taxForeign.default(0), taxSpain: DividendFields.shape.taxSpain.default(0) }),
  record_contribution: Contribution.omit({ type: true }).extend({ ...movementDefaults, accountId: Contribution.shape.accountId, fromCash: z.boolean().default(false) }),
  update_prices: z.object({
    prices: z.array(Price.extend({ company: Price.shape.company.optional(), fx: z.number().positive().optional() })).min(1).max(50),
  }),
  update_account: z.object({ id: Account.shape.id, cash: Account.shape.cash.optional(), items: Account.shape.items.optional(), asOf: Account.shape.asOf }),
  add_news: z.object({ news: z.array(NewsItem.extend({ id: NewsItem.shape.id.optional() })).min(1).max(50) }),
  add_opportunities: z.object({ opportunities: z.array(Opportunity.extend({ id: Opportunity.shape.id.optional() })).min(1).max(20) }),
  set_events: z.object({ events: z.array(CalendarEvent).max(100) }),
  save_analysis: Analysis,
  save_fund: Fund,
  save_summary: Summary.omit({ id: true, date: true }).extend({ date: Summary.shape.date.optional() }),
  save_profiles: z.object({ profiles: z.array(Profile).min(1).max(50) }),
  discard_company: z.object({ ticker: Purchase.shape.ticker, reason: z.string().min(1).max(2000), comebackIf: z.string().min(1).max(2000) }),
  update_plan: PlanTranche,
  cleanup: z.object({ newsDays: z.number().int().min(1).max(365).default(14), oppDays: z.number().int().min(1).max(365).default(30) }),
  follow_company: z.object({ ticker: Purchase.shape.ticker, company: Purchase.shape.company, why: z.string().max(2000).optional() }),
};

type In<K extends keyof typeof inputs> = z.output<(typeof inputs)[K]>;

// ---- Operations ----

export function ops(store: DataStore, today: () => string = todayMadrid) {
  const all = async <K extends Kind>(kind: K) => store.list(kind);
  const config = async () => {
    const [c] = await all('config');
    if (!c) throw new Error('No configuration found: import the initial data first.');
    return c;
  };
  const owned = async () => openLots(await all('purchases'), await all('movements'));
  const record = async (m: Entity['movements']) => {
    const [accounts, purchases, movements] = await Promise.all([all('accounts'), all('purchases'), all('movements')]);
    const { account, cashAfter } = applyMovement(accounts, purchases, movements, m); // throws before any write
    await store.put('movements', [m]);
    if (account) await store.put('accounts', [account]);
    return { recorded: m, cashAfter, accountChanged: account !== null,
      ...(cashAfter < 0 && { warning: 'Cash is negative: check the real cash with the user and fix it with update_account.' }) };
  };

  return {
    async get_portfolio() {
      const t = today();
      const [accounts, bought, movements, prices, plan, watch, discarded, opportunities, saved, closes, payouts, funds, profiles, notes, summaries, cfg] = await Promise.all([
        all('accounts'), all('purchases'), all('movements'), all('prices'), all('plan'), all('watch'), all('discarded'), all('opportunities'), all('history'), all('closes'), all('dividends'), all('funds'), all('profiles'), all('notes'), all('summaries'), config(),
      ]);
      const history = dailyHistory(saved, closes);
      const days = performanceDays(bought, movements, prices, history, t);
      const inside = xray(holdings(accounts, openLots(bought, movements), prices), funds, profiles);
      const upcoming = expectedDividends(payouts, bought, movements, t);
      const { open: purchases, realized } = matchSales(bought, movements); // what is still held after the sales (FIFO)
      // A summary, not the raw history (it grows every day): enough to see trends and gaps.
      const monthAgo = addDays(t, -30);
      const historySummary = [...new Set(history.map((h) => h.ticker))].map((ticker) => {
        const pts = history.filter((h) => h.ticker === ticker && h.eur).sort((a, b) => a.d.localeCompare(b.d));
        const old = pts.filter((h) => h.d <= monthAgo).at(-1);
        return { ticker, points: pts.length, firstDate: pts[0]?.d ?? null, lastDate: pts.at(-1)?.d ?? null, closeAboutMonthAgo: old ? { d: old.d, eur: old.eur } : null };
      });
      const total = netWorth(accounts, purchases, prices);
      const monthly = accounts.reduce((a, x) => a + x.monthly, 0);
      return {
        today: t,
        accounts: accounts.map((a) => ({ ...a, value: accountValue(a, purchases, prices), daysOld: daysBetween(a.asOf, t) })),
        purchases: bought, movements, prices, historySummary, plan, watch, discarded,
        opportunities: opportunities.filter((o) => daysBetween(o.date, t) <= 30),
        notes, lastSummary: summaries.map((s) => s.date).sort().at(-1) ?? null,
        config: cfg,
        computed: {
          netWorth: total,
          positions: positions(purchases, prices),
          realized: {
            sales: realized.map((r) => ({ id: r.sale.id, date: r.sale.date, ticker: r.sale.ticker, shares: r.sale.shares, cost: r.cost, proceeds: r.proceeds, gain: r.gain, pct: r.pct })),
            gain: realized.reduce((s, r) => s + r.gain, 0),
            netDividends: movements.filter(isDividend).reduce((s, d) => s + dividendNet(d), 0),
          },
          dividends: {
            announced: upcoming.filter((d) => !d.estimate),
            estimated: upcoming.filter((d) => d.estimate),
            paidButNotRecorded: unrecordedDividends(payouts, bought, movements, t),
            checked: payouts.map((p) => ({ ticker: p.ticker, fetched: p.fetched, source: p.source })),
            note: 'Next 12 months for the shares held, gross and in EUR at the exchange rate of the download. estimated repeats the payments of the last 12 months: never present it as announced or certain. A company missing from checked is unknown, not a company without dividends.',
          },
          tax: {
            years: taxYears(bought, movements, +t.slice(0, 4)).map(({ sales, dividends: paid, ...y }) => ({ ...y, deferredLosses: sales.reduce((s, x) => s + x.deferred, 0), sales: sales.length, dividends: paid.length })),
            note: 'Spanish income tax (common territory), for information only: the user must check it with the tax office. gains already leaves out losses deferred by buying back within two months; carry is what is left to offset and lasts four years. result assumes no other savings income and no personal allowance. Sales of funds and crypto are not recorded.',
          },
          xray: {
            funds: funds.map((f) => ({ item: f.item, isin: f.isin ?? null, asOf: f.asOf, daysOld: daysBetween(f.asOf, t), source: f.source, url: f.url ?? null, ter: f.ter })),
            topCompanies: inside.companies.slice(0, 15),
            sharesAlsoInsideFunds: inside.overlap.map((c) => ({ ticker: c.ticker, direct: c.direct, throughFunds: c.through, pctOfInvested: c.share })),
            sectors: inside.sectors, countries: inside.countries, costs: inside.costs, coveragePct: inside.coverage,
            productsWithoutData: inside.missing, sharesWithoutProfile: inside.noProfile,
            note: 'Weights through funds are a minimum: sources name only the biggest companies (coveragePct of the money in funds). unknown is money without detail; never spread it or guess it.',
          },
          performance: {
            since: days[0]?.d ?? null,
            ttwrorPct: days.at(-1)?.ttwror ?? null,
            irr: irr(days),
            maxDrawdown: maxDrawdown(days),
            indexes: INDEXES.map((x) => {
              const c = closes.find((k) => k.ticker === x.id);
              return { name: x.name, followedThrough: x.fund, pct: indexSeries(days, c).at(-1)?.v ?? null, sameMoney: sameMoney(days, c), closesFetched: c?.fetched ?? null };
            }),
            note: 'Individual shares only, in EUR, fees and dividends included. ttwrorPct and irr.period are for the whole time since the first purchase, not yearly. irr.annual is null under one year.',
          },
          alerts: alerts({ accounts, purchases, prices, plan, config: cfg, today: t }),
          goal: {
            target: cfg.goals.netWorth,
            monthlyContributions: monthly,
            monthsAtCurrentContributions: goalMonths(cfg.goals.netWorth, total, monthly),
            note: 'Only contributions, no returns assumed.',
          },
        },
      };
    },

    async record_purchase(input: In<'record_purchase'>) {
      const purchase: Entity['purchases'] = { ...input, id: input.id ?? newId(`p-${input.ticker.toLowerCase()}`), accountId: input.accountId ?? DEFAULT_ACCOUNT };
      const [accounts, plan, purchases] = await Promise.all([all('accounts'), all('plan'), all('purchases')]);
      if (purchases.some((p) => p.id === purchase.id)) throw new Error(`Purchase '${purchase.id}' already exists. Nothing was recorded.`);
      const { account, tranche, cost, cashAfter } = applyPurchase(accounts, plan, purchase); // throws before any write
      await store.put('purchases', [purchase]);
      await store.put('accounts', [account]);
      if (tranche) await store.put('plan', [tranche]);
      return { recorded: purchase, cost, cashAfter, trancheMarkedDone: tranche?.id ?? null,
        ...(cashAfter < 0 && { warning: 'Cash is now negative: check the real cash with the user and fix it with update_account.' }) };
    },

    async record_sale(input: In<'record_sale'>) {
      const id = input.id ?? newId(`v-${input.ticker.toLowerCase()}`);
      const r = await record({ ...input, type: 'venda', id });
      const sale = matchSales(await all('purchases'), await all('movements')).realized.find((x) => x.sale.id === id)!;
      return { ...r, cost: sale.cost, proceeds: sale.proceeds, realizedGain: sale.gain, realizedPct: sale.pct };
    },

    async record_dividend(input: In<'record_dividend'>) {
      const d = Dividend.parse({ ...input, type: 'dividend', id: input.id ?? newId(`d-${input.ticker.toLowerCase()}`) });
      return { ...(await record(d)), net: dividendNet(d) };
    },

    async record_contribution(input: In<'record_contribution'>) {
      return record({ ...input, type: 'aportacio', id: input.id ?? newId('a') });
    },

    async update_prices({ prices }: In<'update_prices'>) {
      const [existing, purchases, watch] = await Promise.all([all('prices'), all('purchases'), all('watch')]);
      const names = new Map<string, string>();
      for (const x of [...watch, ...purchases]) names.set(x.ticker, x.company);
      const { rows, history, updated, skipped } = planPriceUpdate(existing, names, prices);
      await store.put('prices', rows);
      await store.put('history', history); // keyed ticker|day: re-sending a day replaces it, never duplicates
      return { updated, skipped, historyPoints: history.length };
    },

    async update_account(input: In<'update_account'>) {
      const acc = (await all('accounts')).find((a) => a.id === input.id);
      if (!acc) throw new Error(`Unknown account '${input.id}'.`);
      const next = { ...acc, asOf: input.asOf, ...(input.cash !== undefined && { cash: input.cash }), ...(input.items && { items: input.items }) };
      await store.put('accounts', [next]);
      return { updated: next };
    },

    async add_news({ news }: In<'add_news'>) {
      const existing = await all('news');
      const seen = new Set(existing.flatMap((n) => [n.url, `${n.date}|${n.title.toLowerCase()}`]));
      const added: Entity['news'][] = [];
      let duplicates = 0;
      for (const n of news) {
        const keys = [n.url, `${n.date}|${n.title.toLowerCase()}`];
        if (keys.some((k) => seen.has(k))) { duplicates++; continue; }
        keys.forEach((k) => seen.add(k));
        added.push({ ...n, id: n.id ?? newId('n') });
      }
      await store.put('news', added);
      return { added: added.length, duplicates };
    },

    async add_opportunities({ opportunities }: In<'add_opportunities'>) {
      const t = today();
      const recent = new Set((await all('opportunities')).filter((o) => daysBetween(o.date, t) <= 30).map((o) => o.ticker));
      const followed = new Set((await all('watch')).map((w) => w.ticker));
      const added: Entity['opportunities'][] = [], skipped: string[] = [];
      for (const o of opportunities) {
        if (recent.has(o.ticker) || followed.has(o.ticker)) { skipped.push(o.ticker); continue; }
        recent.add(o.ticker);
        added.push({ ...o, id: o.id ?? newId('o') });
      }
      await store.put('opportunities', added);
      return { added: added.map((o) => o.ticker), skippedAlreadySuggestedOrFollowed: skipped };
    },

    async set_events({ events }: In<'set_events'>) {
      const t = today(), horizon = addDays(t, 30);
      const cfg = await config();
      const kept = cfg.events.filter((e) => e.date > horizon); // beyond the window the caller replaces
      const next = [...kept, ...events.filter((e) => e.date >= t)].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
      // shortcut: read-modify-write on config without locking; fine for one user, revisit if several writers appear.
      await store.put('config', [{ ...cfg, events: next }]);
      return { events: next.length, removedPast: cfg.events.filter((e) => e.date < t).length };
    },

    async save_analysis(a: In<'save_analysis'>) {
      const existed = (await all('analyses')).some((x) => x.ticker === a.ticker);
      await store.put('analyses', [a]);
      return { saved: a.ticker, replacedPrevious: existed };
    },

    async save_fund(f: In<'save_fund'>) {
      const names = (await all('accounts')).flatMap((a) => a.items.map((i) => i.name));
      if (!names.includes(f.item)) throw new Error(`No fund or product is called '${f.item}'. Use one of these exact names: ${names.join(', ') || 'none'}. Nothing was saved.`);
      if (f.asOf > today()) throw new Error('asOf is in the future. Nothing was saved.');
      const old = (await all('funds')).find((x) => x.item === f.item);
      if (old && old.asOf > f.asOf) throw new Error(`The saved composition is newer (${old.asOf}). Nothing was saved.`);
      await store.put('funds', [f]);
      const sum = (l: { pct: number }[]) => Math.round(l.reduce((s, x) => s + x.pct, 0) * 100) / 100;
      return { saved: f.item, replaced: old?.asOf ?? null, coveredPct: { companies: sum(f.companies), sectors: sum(f.sectors), countries: sum(f.countries) } };
    },

    async save_summary(s: In<'save_summary'>) {
      const t = today(), date = s.date ?? t;
      if (date > t) throw new Error('The date is in the future. Nothing was saved.');
      const old = await all('summaries');
      await store.put('summaries', [{ ...s, id: date, date }]); // one a day: sending it again replaces it
      const extra = old.map((x) => x.id).filter((id) => id !== date).sort().reverse().slice(51); // a year of them
      if (extra.length) await store.remove('summaries', extra);
      return { saved: date, replaced: old.some((x) => x.id === date) };
    },

    async save_profiles({ profiles }: In<'save_profiles'>) {
      await store.put('profiles', profiles);
      return { saved: profiles.map((p) => p.ticker) };
    },

    async discard_company({ ticker, reason, comebackIf }: In<'discard_company'>) {
      const item = (await all('watch')).find((w) => w.ticker === ticker);
      if (!item) throw new Error(`${ticker} is not in the watchlist.`);
      if ((await owned()).some((p) => p.ticker === ticker)) throw new Error(`${ticker} is owned: never discard a company the user owns. Leave the decision to the user.`);
      if ((await all('plan')).some((t) => t.ticker === ticker && t.status === 'Pendent')) throw new Error(`${ticker} has pending plan tranches: leave the decision to the user.`);
      const discarded = { ticker, company: item.company, date: today(), reason, comebackIf };
      await store.put('discarded', [discarded]);
      await store.remove('watch', [ticker]);
      return { discarded };
    },

    async update_plan(t: In<'update_plan'>) {
      const existed = (await all('plan')).some((p) => p.id === t.id);
      await store.put('plan', [t]);
      return { saved: t.id, created: !existed };
    },

    async cleanup({ newsDays, oppDays }: In<'cleanup'>) {
      const t = today();
      const news = (await all('news')).filter((n) => daysBetween(n.date, t) > newsDays);
      const opps = (await all('opportunities')).filter((o) => daysBetween(o.date, t) > oppDays);
      await store.remove('news', news.map((n) => n.id));
      await store.remove('opportunities', opps.map((o) => o.id));
      return {
        removedNews: news.map((n) => ({ date: n.date, title: n.title })),
        removedOpportunities: opps.map((o) => ({ date: o.date, ticker: o.ticker })),
      };
    },

    async follow_company({ ticker, company, why }: In<'follow_company'>) {
      const existing = (await all('watch')).find((w) => w.ticker === ticker);
      if (existing) {
        await store.put('watch', [{ ...existing, company, why: why ?? existing.why }]); // fixes the name/reason, keeps addedAt
        return { followed: ticker, alreadyFollowed: true, updated: { company, why: why ?? existing.why } };
      }
      await store.put('watch', [{ ticker, company, why, addedAt: today() }]);
      const wasDiscarded = (await all('discarded')).some((d) => d.ticker === ticker);
      if (wasDiscarded) await store.remove('discarded', [ticker]);
      return { followed: ticker, alreadyFollowed: false, removedFromDiscarded: wasDiscarded };
    },
  };
}

export type Ops = ReturnType<typeof ops>;
