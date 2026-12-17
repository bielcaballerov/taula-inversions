import { z } from 'zod';

// Limits from CONTEXT.md §7 (security): text fields max 2,000 chars.
const text = z.string().max(2000);
const shortText = z.string().min(1).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
const ticker = z.string().min(1).max(20);
const eur = z.number().finite();
// Links come from the web and end up in <a href>: only http(s), never javascript: or data:.
export const httpUrl = z.string().max(2000).url().refine((u) => /^https?:\/\//i.test(u), 'Only http(s) links');

export const AccountType = z.enum(['accions', 'fons', 'cripto', 'altres']);

export const Account = z.object({
  id: shortText,
  name: shortText,
  broker: shortText.optional(),
  type: AccountType,
  cash: eur,
  monthly: eur.nonnegative(),
  asOf: date,
  items: z.array(z.object({ name: shortText, invested: eur.nullable(), value: eur })).max(100),
  note: text.optional(),
  color: z.string().max(20).optional(),
});

export const Purchase = z.object({
  id: shortText,
  date,
  ticker,
  company: shortText,
  shares: z.number().positive(),
  price: z.number().positive(),
  fee: eur.nonnegative(),
  accountId: shortText.optional(),
  planId: shortText.optional(),
  note: text.optional(),
  /** false when recording it left the cash of the account alone (imported from a file) */
  applied: z.boolean().optional(),
});

const movement = { id: shortText, date, accountId: shortText, note: text.optional(),
  /** false when the figures of the account already included it, so recording it changed nothing there */
  applied: z.boolean() };

export const Sale = z.object({
  ...movement, type: z.literal('venda'), ticker, company: shortText,
  shares: z.number().positive(), price: z.number().positive(), fee: eur.nonnegative(),
});

const DividendFields = z.object({
  ...movement, type: z.literal('dividend'), ticker, company: shortText,
  gross: eur.positive(),
  /** Withheld abroad and in Spain: kept apart because the tax return treats them differently */
  taxForeign: eur.nonnegative(), taxSpain: eur.nonnegative(),
});
export const Dividend = DividendFields.refine((d) => d.taxForeign + d.taxSpain <= d.gross, 'Withheld tax is more than the gross dividend');
/** Without the check, so the MCP server can extend it. */
export { DividendFields };

export const Contribution = z.object({
  ...movement, type: z.literal('aportacio'),
  /** Name of the account item (a fund or a crypto product) */
  item: shortText, amount: eur.positive(),
  /** true when the money comes from the cash of the account, false when it comes from the bank */
  fromCash: z.boolean(),
});

/** Everything that moves money besides purchases. */
export const Movement = z.union([Sale, Dividend, Contribution]);

export const Price = z.object({
  ticker,
  company: shortText,
  priceEur: z.number().positive(),
  priceUsd: z.number().positive().optional(),
  asOf: date,
  source: shortText,
});

export const HistoryPoint = z.object({
  ticker,
  d: date,
  eur: z.number().positive().optional(),
  usd: z.number().positive().optional(),
  fx: z.number().positive().optional(),
});

/** Daily closes in EUR of one company or index, oldest first. One row per ticker, replaced whole. */
export const Closes = z.object({
  ticker,
  /** Day it was downloaded */
  fetched: date,
  source: shortText,
  points: z.array(z.tuple([date, z.number().positive()])).min(1).max(5000),
});

/** Dividends per share paid and announced by a company, oldest first. One row per ticker, replaced whole. */
export const Payouts = z.object({
  ticker,
  fetched: date,
  source: shortText,
  currency: z.string().regex(/^[A-Z]{3}$/),
  /** EUR for one unit of the currency on the day it was saved */
  eurRate: z.number().positive(),
  items: z.array(z.object({ /** Ex-dividend day */ ex: date, /** Payment day, null if not announced */ pay: date.nullable(), amount: z.number().positive() })).max(200),
});

export const SECTORS = ['tecnologia', 'comunicacions', 'consum-discrecional', 'consum-basic', 'salut', 'finances', 'industria', 'energia', 'materials', 'serveis', 'immobiliari'] as const;
export const Sector = z.enum(SECTORS);
const weight = z.number().positive().max(100);
const country = z.string().regex(/^[A-Z]{2}$/, 'ISO 3166 code, e.g. US');
const weights = <T extends z.ZodType<{ pct: number }>>(item: T, key: (x: z.output<T>) => string, max: number) =>
  z.array(item).max(max)
    .refine((l) => l.reduce((s, x) => s + x.pct, 0) <= 101, 'The weights add up to more than 100 %')
    .refine((l) => new Set(l.map(key)).size === l.length, 'Repeated entry: add its weights into one');

/** What a fund holds inside, from its factsheet. One row per fund; `item` is the exact name used in the account. Lists may be partial. */
export const Fund = z.object({
  item: shortText,
  isin: z.string().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/).optional(),
  asOf: date,
  source: shortText,
  url: httpUrl.optional(),
  /** Ongoing charge in % a year, null if unknown */
  ter: z.number().min(0).max(10).nullable(),
  companies: weights(z.object({ name: shortText, ticker: ticker.optional(), pct: weight }), (c) => c.ticker ?? c.name.toLowerCase(), 100),
  sectors: weights(z.object({ sector: Sector, pct: weight }), (s) => s.sector, 11),
  countries: weights(z.object({ country, pct: weight }), (c) => c.country, 100),
});

/** Sector and country of a company held directly. */
export const Profile = z.object({ ticker, sector: Sector, country, asOf: date, source: shortText });

const tag = z.string().trim().min(1).max(40);
/** The user's own tags and notes on a company or fund. `id` is the ticker, or the exact name of the fund. */
export const Note = z.object({ id: shortText, tags: z.array(tag).max(12), note: text, updated: date });
/** A saved filter: some accounts and some tags. Empty lists mean all. */
export const View = z.object({ id: shortText, name: z.string().trim().min(1).max(40), accounts: z.array(shortText).max(50), tags: z.array(tag).max(12) });
/** Weekly summary written by Claude. Plain text. */
export const Summary = z.object({ id: shortText, date, title: shortText, body: z.string().min(1).max(6000), sources: z.array(httpUrl).max(30) });

export const PlanTranche = z.object({
  id: shortText,
  ticker,
  company: shortText,
  tranche: shortText,
  amount: z.number().positive(),
  fromDate: date.optional(),
  condition: text,
  status: z.enum(['Pendent', 'Fet', 'Descartat']),
  note: text.optional(),
});

export const WatchItem = z.object({
  ticker,
  company: shortText,
  size: shortText.optional(),
  sector: shortText.optional(),
  why: text.optional(),
  addedAt: date,
});

export const Analysis = z.object({
  ticker,
  company: shortText,
  date,
  theme: shortText.optional(),
  scores: z.array(z.object({ criterion: shortText, score: z.number().int().min(1).max(5), note: text })).max(30),
  checklist: z.array(z.object({ item: text, ok: z.boolean().nullable() })).max(50),
  strategy: text,
  verdict: z.enum(['seguir', 'descartar', 'esperar']),
  body: z.string().max(20000),
  sources: z.array(httpUrl).max(50),
});

export const Opportunity = z.object({
  id: shortText,
  date,
  company: shortText,
  ticker,
  size: shortText,
  sector: shortText,
  what: text,
  why: text,
  watchFor: text,
  risk: text,
  url: httpUrl,
});

export const Discarded = z.object({
  ticker,
  company: shortText,
  date,
  reason: text,
  comebackIf: text,
});

export const NewsItem = z.object({
  id: shortText,
  date,
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  ticker,
  company: shortText,
  scope: z.enum(['cartera', 'seguiment', 'mercat']),
  title: text,
  summary: text.optional(),
  impact: z.enum(['positiu', 'negatiu', 'incert']),
  rumor: z.boolean(),
  source: shortText,
  url: httpUrl,
  size: shortText.optional(),
  sector: shortText.optional(),
  why: text.optional(),
  risk: text.optional(),
});

export const CalendarEvent = z.object({
  date,
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  label: text,
  ticker: ticker.optional(),
});

export const Config = z.object({
  budget: eur.nonnegative(),
  rules: z.object({
    maxWeight: z.number().min(0).max(100),
    capPct: z.number().min(0).max(100),
    minTranche: eur.nonnegative(),
    fee: eur.nonnegative(),
    /** Most money to put in individual shares. Optional: see stockCap(). */
    stockCapEur: eur.positive().optional(),
  }),
  goals: z.object({
    netWorth: eur.positive(),
    g2name: shortText.optional(),
    g2target: eur.positive().optional(),
    g2date: date.optional(),
    g2acc: shortText.optional(),
  }),
  funds: z.array(z.object({ name: shortText, weight: z.number().min(0).max(100) })).max(50),
  themes: z.record(ticker, shortText),
  events: z.array(CalendarEvent).max(200),
  style: z.string().max(50),
});

export type AccountType = z.infer<typeof AccountType>;
export type Account = z.infer<typeof Account>;
export type Purchase = z.infer<typeof Purchase>;
export type Sale = z.infer<typeof Sale>;
export type Dividend = z.infer<typeof Dividend>;
export type Contribution = z.infer<typeof Contribution>;
export type Movement = z.infer<typeof Movement>;
export type Price = z.infer<typeof Price>;
export type HistoryPoint = z.infer<typeof HistoryPoint>;
export type Closes = z.infer<typeof Closes>;
export type Payouts = z.infer<typeof Payouts>;
export type Sector = z.infer<typeof Sector>;
export type Fund = z.infer<typeof Fund>;
export type Profile = z.infer<typeof Profile>;
export type Note = z.infer<typeof Note>;
export type View = z.infer<typeof View>;
export type Summary = z.infer<typeof Summary>;
export type PlanTranche = z.infer<typeof PlanTranche>;
export type WatchItem = z.infer<typeof WatchItem>;
export type Analysis = z.infer<typeof Analysis>;
export type Opportunity = z.infer<typeof Opportunity>;
export type Discarded = z.infer<typeof Discarded>;
export type NewsItem = z.infer<typeof NewsItem>;
export type CalendarEvent = z.infer<typeof CalendarEvent>;
export type Config = z.infer<typeof Config>;

/** Every collection the store holds, with its schema. `config` holds a single row. */
export const schemas = {
  accounts: Account,
  purchases: Purchase,
  movements: Movement,
  prices: Price,
  history: HistoryPoint,
  closes: Closes,
  dividends: Payouts,
  funds: Fund,
  profiles: Profile,
  notes: Note,
  views: View,
  summaries: Summary,
  plan: PlanTranche,
  watch: WatchItem,
  analyses: Analysis,
  opportunities: Opportunity,
  discarded: Discarded,
  news: NewsItem,
  config: Config,
} as const;

export type Kind = keyof typeof schemas;
export type Entity = { [K in Kind]: z.infer<(typeof schemas)[K]> };
export const kinds = Object.keys(schemas) as Kind[];
