import { McpServer, type ToolAnnotations } from '@modelcontextprotocol/server';
import type { DataStore } from '@inversions/shared';
import { inputs, ops, todayMadrid } from './ops';

const RULES =
  'Rules: never recommend buying or selling or when to do it; never invent figures or dates; ' +
  'mark anything not confirmed by a reliable source as rumor; every news item needs its source and URL; ' +
  'if Anthropic is discussed, disclose that Claude is an Anthropic model (conflict of interest).';

const write: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const destructive: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

type Def = { title: string; description: string; annotations: ToolAnnotations };

const defs: Record<keyof ReturnType<typeof ops>, Def> = {
  get_portfolio: {
    title: 'Get portfolio',
    description: `Read the whole investment table: accounts, every purchase and movement (sales, dividends, contributions), prices, buying plan, watchlist, the user's own tags and notes, discarded companies, recent opportunities, configuration and computed values (net worth, positions still held with P/L and weights, realized gains by FIFO, net dividends, announced and estimated dividends, what is inside the funds and what they cost, yearly tax figures, performance of the shares against indexes, alerts, goal). All amounts in EUR. Call this first. ${RULES}`,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  record_purchase: {
    title: 'Record purchase',
    description: 'Record a purchase the user says they made (amounts in EUR, fee separately). Its cost (shares × price + fee) is subtracted from the account cash. If planId is given, that plan tranche is marked as done. accountId defaults to "tr". Only record what the user confirmed; afterwards compare cashAfter with what the user says is left and fix it with update_account if they differ.',
    annotations: write,
  },
  record_sale: {
    title: 'Record sale',
    description: 'Record a sale the user says they made (EUR per share, fee separately). The oldest shares are sold first (FIFO) and shares × price − fee is added to the account cash. Refused if more shares are sold than were held on that date. Set applied to false only when the stored cash of the account already includes it. The realized gain returned is an informational calculation, not tax advice. Only record what the user confirmed.',
    annotations: write,
  },
  record_dividend: {
    title: 'Record dividend',
    description: 'Record a dividend the user received, in EUR: gross amount, tax withheld abroad (taxForeign) and in Spain (taxSpain). The net amount is added to the account cash. If the user only knows the net amount, ask for the withheld taxes; never estimate them. Set applied to false only when the stored cash already includes it.',
    annotations: write,
  },
  record_contribution: {
    title: 'Record contribution',
    description: 'Record money the user put into a fund or crypto product. item is the exact name of the account item (see accounts in get_portfolio). It raises both the value and the invested amount of the item, so it never counts as a gain. fromCash: true when the money came from the cash of that account. Set applied to false when the stored value of the item already includes it (compare the date with asOf of the account and ask if unsure).',
    annotations: write,
  },
  update_prices: {
    title: 'Update prices',
    description: 'Save the latest price of each ticker (EUR, plus USD and the ECB EUR/USD rate if known) with the date of the quote and its source, and add that day to the price history. Only use prices found in a reliable source; never estimate. A price older than the stored one only updates the history.',
    annotations: { ...write, idempotentHint: true },
  },
  update_account: {
    title: 'Update account',
    description: 'Update the cash and/or manually valued items (funds, crypto) of an account, with the date the values are from. Only values the user gave or a reliable source confirmed.',
    annotations: { ...write, idempotentHint: true },
  },
  add_news: {
    title: 'Add news',
    description: `Add news items (max 50). Duplicates by URL or by same date and title are skipped. scope: "cartera" (companies owned), "seguiment" (watchlist) or "mercat" (other market news). Text only, no HTML. ${RULES}`,
    annotations: write,
  },
  add_opportunities: {
    title: 'Add opportunities',
    description: 'Add 3-5 companies suggested to follow and study (never as a buy recommendation, never as a safe bet). Prefer variety of sizes and sectors, especially outside AI. Companies already suggested in the last 30 days or already followed are skipped.',
    annotations: write,
  },
  set_events: {
    title: 'Set calendar events',
    description: 'Replace the calendar events of the next 30 days with this list (earnings, lock-up expiries, index changes...). Past events are removed; events beyond 30 days are kept. Only confirmed dates; say "not confirmed" in the label otherwise.',
    annotations: { ...write, idempotentHint: true },
  },
  save_analysis: {
    title: 'Save company analysis',
    description: `Save or replace the analysis card of a company: scores per criterion (1-5), pre-purchase checklist, entry strategy in tranches, verdict (seguir/descartar/esperar), body and sources. ${RULES}`,
    annotations: { ...write, idempotentHint: true },
  },
  save_fund: {
    title: 'Save what a fund holds',
    description: 'Save or replace the composition of one fund or product: its exact name in the account, ISIN, yearly cost (ter, in %), biggest companies, sectors and countries with their weights in %, the date of those figures, and the source. Only figures read in the factsheet or the manager\'s site of that exact fund (check the ISIN); leave out what the source does not say, never estimate it. Add share classes of one company together and use the ticker the user holds. Map the sectors to the 11 fixed ids.',
    annotations: { ...write, idempotentHint: true },
  },
  save_summary: {
    title: 'Save the weekly summary',
    description: `Save the summary of the week that the app shows in Home and in the news: a short title, the body in Catalan and plain text (no HTML or Markdown; blank lines between parts) and the links used. One per day; sending it again replaces it. ${RULES}`,
    annotations: { ...write, idempotentHint: true },
  },
  save_profiles: {
    title: 'Save sector and country of shares',
    description: 'Save the sector (one of 11 fixed ids) and the country (ISO code of the headquarters) of companies the user holds directly, with source and date, so they add up with the funds.',
    annotations: { ...write, idempotentHint: true },
  },
  discard_company: {
    title: 'Discard company',
    description: 'Remove a company from the watchlist and move it to the discarded list, with the reason and the condition to look at it again. Refused for companies the user owns or has pending plan tranches for. Ask the user before calling this.',
    annotations: destructive,
  },
  update_plan: {
    title: 'Create or update plan tranche',
    description: 'Create or modify a tranche of the buying plan (amount in EUR, earliest date, condition, status). Only when the user asks; the plan is the user\'s decision.',
    annotations: { ...write, idempotentHint: true },
  },
  cleanup: {
    title: 'Clean up old items',
    description: 'Delete news older than newsDays (default 14) and opportunities older than oppDays (default 30). Returns what was deleted.',
    annotations: destructive,
  },
  follow_company: {
    title: 'Follow company',
    description: 'Add a company to the watchlist. ONLY when the user explicitly asks to follow it; never on your own initiative. If it is already followed, this only corrects its company name and reason (allowed without asking, e.g. when the name is just the ticker).',
    annotations: { ...write, idempotentHint: true },
  },
};

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 1) }] });

export function createServer(store: DataStore, today: () => string = todayMadrid) {
  const server = new McpServer({ name: 'inversions', version: '0.1.0' });
  const o = ops(store, today);
  for (const [name, def] of Object.entries(defs) as [keyof typeof defs, Def][]) {
    const inputSchema = name === 'get_portfolio' ? undefined : inputs[name];
    server.registerTool(name, { ...def, inputSchema }, async (args: unknown) =>
      json(await (o[name] as (a: unknown) => Promise<unknown>)(args)));
  }
  return server;
}
