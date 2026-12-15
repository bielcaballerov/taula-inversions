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
});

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
export type Price = z.infer<typeof Price>;
export type HistoryPoint = z.infer<typeof HistoryPoint>;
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
  prices: Price,
  history: HistoryPoint,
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
