import { DEFAULT_ACCOUNT } from './calc';
import { isDividend, isSale, sellable } from './movements';
import { Movement, Purchase } from './schemas';

/** Rows of a CSV, whatever its separator. Quotes may hold separators, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, ''), head = s.slice(0, s.search(/\r|\n/) + 1 || s.length);
  const sep = [';', '\t', ','].sort((a, b) => head.split(b).length - head.split(a).length)[0]!;
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endRow = () => { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { cell = ''; quoted = true; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
}

export const CSV_FIELDS = ['date', 'type', 'ticker', 'company', 'shares', 'price', 'amount', 'fee', 'currency', 'taxForeign', 'taxSpain'] as const;
export type CsvField = (typeof CSV_FIELDS)[number];
export type CsvMap = Partial<Record<CsvField, number>>;
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Words brokers use in their headers, in English, Spanish, Catalan and German. Order matters: the most precise first.
const HEADERS: Record<CsvField, RegExp> = {
  date: /^(date|datetime|fecha|data|datum|trade date|fecha de (operacion|valor)|data d operacio)\b/,
  type: /^(type|transaction type|tipo|tipus|operacion|operacio|typ|action|side|transaction)\b/,
  ticker: /^(ticker|symbol|simbolo|simbol|isin)\b/,
  company: /^(company|empresa|name|nombre|nom|producto|producte|product|security|valor|instrument|descripcion|description)\b/,
  shares: /^(shares|quantity|qty|no of shares|cantidad|quantitat|acciones|accions|titulos|titols|participaciones|numero|anzahl|stuck)\b/,
  price: /^(price|price share|precio|preu|kurs|cotizacion)\b/,
  amount: /^(amount|total|gross|bruto|brut|importe|import|betrag|total amount|net)\b/,
  fee: /^(fee|fees|commission|comision|comissio|comisiones|comissions|gastos|gebuhr|costes|transaction costs?)\b/,
  currency: /^(currency|divisa|moneda|wahrung)\b/,
  taxForeign: /^(withholding tax|retencion (origen|extranjero)|retingut a fora|retencio (a l )?origen)\b/,
  taxSpain: /^(retencion( espana| destino)?|retingut( a espanya| aqui)?|retencio( espanya)?)$/,
};
export function guessColumns(header: string[]): CsvMap {
  const map: CsvMap = {}, taken = new Set<number>(), names = header.map(plain);
  for (const f of ['ticker', 'taxForeign', 'taxSpain', 'date', 'type', 'company', 'shares', 'price', 'fee', 'currency', 'amount'] as const) {
    const at = names.findIndex((n, i) => !taken.has(i) && HEADERS[f].test(n));
    if (at >= 0) { map[f] = at; taken.add(at); }
  }
  return map;
}

/** Reads the numbers of a column the same way: the decimal sign is worked out from all of them. */
export function numberReader(values: string[]) {
  const clean = (v: string) => v.replace(/[^\d.,\-−]/g, '').replace('−', '-');
  const all = values.map(clean).filter(Boolean);
  const comma = all.some((v) => v.includes(',') && v.lastIndexOf(',') > v.lastIndexOf('.') && (v.split(',').length === 2));
  const dot = all.some((v) => v.includes('.') && v.lastIndexOf('.') > v.lastIndexOf(',') && (v.split('.').length === 2));
  // "1,234" next to "12.50": the comma splits thousands. With commas only, it is the decimal sign.
  const decimal = comma && dot ? (all.some((v) => /,\d{3}(\D|$)/.test(v)) && !all.some((v) => /,(\d{1,2}|\d{4,})$/.test(v)) ? '.' : ',') : comma ? ',' : '.';
  return (v: string | undefined) => {
    const t = clean(v ?? '');
    if (!/\d/.test(t)) return NaN;
    return Number(decimal === ',' ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, ''));
  };
}

/** YYYY-MM-DD from ISO, 31/12/2026, 31.12.26 or 12/31/2026 (only if some row can't be day first). '' if it is not a date. */
export function dateReader(values: string[]) {
  const part = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})(?!\d)/;
  const american = values.some((v) => Number(part.exec(v)?.[2]) > 12) && !values.some((v) => Number(part.exec(v)?.[1]) > 12);
  return (v: string | undefined) => {
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? ''), m = part.exec(v ?? '');
    const [y, mo, d] = iso ? [iso[1]!, iso[2]!, iso[3]!] : m ? [m[3]!.length === 2 ? `20${m[3]}` : m[3]!, american ? m[1]! : m[2]!, american ? m[2]! : m[1]!] : ['', '', ''];
    const out = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`, at = new Date(out + 'T00:00:00Z');
    return !y || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== out ? '' : out;
  };
}

export function readType(v: string): 'compra' | 'venda' | 'dividend' | null {
  const t = plain(v);
  if (/dividend|dividendo|ausschuttung/.test(t)) return 'dividend';
  if (/\b(sell|sale|sold|venta|venda|verkauf)\b/.test(t)) return 'venda';
  if (/\b(buy|purchase|bought|compra|kauf|savings plan|sparplan|plan de inversion)\b/.test(t)) return 'compra';
  return null;
}

export type Issue = 'tipus' | 'data' | 'futur' | 'divisa' | 'xifres' | 'accions' | 'empresa';
export interface CsvRow { line: number; raw: string; kind: 'compra' | 'venda' | 'dividend' | null; date: string; id: string; company: string; shares: number; price: number; fee: number; gross: number; taxForeign: number; taxSpain: number; issue: Issue | null }

/** Turns the rows under the header into drafts. `id` is the ticker or ISIN of the file, or the name if there is neither. */
export function readRows(rows: string[][], map: CsvMap, today: string): CsvRow[] {
  const col = (f: CsvField) => rows.map((r) => (map[f] === undefined ? '' : r[map[f]!] ?? ''));
  const dates = col('date'), date = dateReader(dates), types = col('type'), ids = col('ticker'), names = col('company'), currency = col('currency');
  const nums = Object.fromEntries((['shares', 'price', 'amount', 'fee', 'taxForeign', 'taxSpain'] as const).map((f) => { const c = col(f), read = numberReader(c); return [f, c.map((v) => Math.abs(read(v)))]; })) as Record<string, number[]>;
  const zero = (n: number) => (Number.isFinite(n) ? n : 0);
  return rows.map((r, i) => {
    const kind = map.type === undefined ? 'compra' : readType(types[i]!), d = date(dates[i]);
    const shares = nums.shares![i]!, fee = zero(nums.fee![i]!), amount = nums.amount![i]!;
    const price = Number.isFinite(nums.price![i]!) ? nums.price![i]! : kind === 'venda' ? (amount + fee) / shares : (amount - fee) / shares;
    const gross = Number.isFinite(amount) ? amount : shares * nums.price![i]!;
    const id = (ids[i] || names[i] || '').trim().toUpperCase();
    const good = (n: number) => Number.isFinite(n) && n > 0;
    const issue: Issue | null = !kind ? 'tipus' : !d ? 'data' : d > today ? 'futur' : currency[i] && !/^(EUR|€)$/i.test(currency[i]!) ? 'divisa' : !id ? 'empresa'
      : (kind === 'dividend' ? good(gross) : good(shares) && good(price)) ? null : 'xifres';
    return { line: i + 2, raw: r.join(' ').slice(0, 80), kind, date: d, id, company: names[i] || ids[i] || '', shares, price, fee, gross, taxForeign: zero(nums.taxForeign![i]!), taxSpain: zero(nums.taxSpain![i]!), issue };
  });
}

/** Ticker and name chosen by the user for each id of the file. Without a ticker, the company is left out. */
export type Symbols = Record<string, { ticker: string; company: string }>;

/**
 * What to save. Rows already in the app are counted and skipped; sales without enough shares come back as issues. Nothing
 * touches the cash of the account (applied: false): its figures are the ones the user already keeps.
 */
export function planImport(rows: CsvRow[], symbols: Symbols, accountId: string, existing: { purchases: Purchase[]; movements: Movement[] }, newId: () => string) {
  const purchases: Purchase[] = [], movements: Movement[] = [], issues: { row: CsvRow; issue: Issue }[] = rows.filter((r) => r.issue).map((row) => ({ row, issue: row.issue! }));
  let duplicates = 0;
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const here = (x: { accountId?: string }) => (x.accountId ?? DEFAULT_ACCOUNT) === accountId;
  const oldBuys = existing.purchases.filter(here), oldMoves = existing.movements.filter(here);
  const take = <T>(list: T[], same: (x: T) => boolean) => { const i = list.findIndex(same); if (i >= 0) list.splice(i, 1); return i >= 0; };
  const order = { compra: 0, dividend: 1, venda: 2 }; // the same day, buy before selling
  for (const r of rows.filter((x) => !x.issue).sort((a, b) => a.date.localeCompare(b.date) || order[a.kind!] - order[b.kind!])) {
    const s = symbols[r.id];
    if (!s?.ticker) continue;
    const base = { id: newId(), date: r.date, accountId, ticker: s.ticker, company: s.company || s.ticker };
    const trade = (x: { ticker: string; date: string; shares: number; price: number }) => x.ticker === s.ticker && x.date === r.date && near(x.shares, r.shares, 1e-4) && near(x.price, r.price, Math.max(0.011, r.price * 0.001));
    if (r.kind === 'compra') {
      if (take(oldBuys, trade)) { duplicates++; continue; }
      const p = Purchase.safeParse({ ...base, shares: r.shares, price: r.price, fee: r.fee, applied: false });
      p.success ? purchases.push(p.data) : issues.push({ row: r, issue: 'xifres' });
      continue;
    }
    if (take(oldMoves, (m) => (r.kind === 'venda' ? isSale(m) && trade(m) : isDividend(m) && m.ticker === s.ticker && m.date === r.date && near(m.gross, r.gross, 0.011)))) { duplicates++; continue; }
    if (r.kind === 'venda' && r.shares > sellable([...existing.purchases, ...purchases], [...existing.movements, ...movements], s.ticker, accountId, r.date) + 1e-6) { issues.push({ row: r, issue: 'accions' }); continue; }
    const m = Movement.safeParse({ ...base, applied: false, ...(r.kind === 'venda' ? { type: 'venda', shares: r.shares, price: r.price, fee: r.fee } : { type: 'dividend', gross: r.gross, taxForeign: r.taxForeign, taxSpain: r.taxSpain }) });
    m.success ? movements.push(m.data) : issues.push({ row: r, issue: 'xifres' });
  }
  return { purchases, movements, duplicates, issues: issues.sort((a, b) => a.row.line - b.row.line) };
}
