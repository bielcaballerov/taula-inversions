import type { Holding } from './holdings';
import type { Fund, Profile, Sector } from './schemas';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export interface CompanyExposure {
  key: string; name: string; ticker?: string;
  /** EUR held as shares, and EUR held through funds */
  direct: number; through: number; total: number;
  /** % of everything invested */
  share: number;
  parts: { fund: string; value: number; pct: number }[];
}
export interface Slice<T extends string = string> { id: T; value: number; share: number }

/**
 * What is inside the funds, added to the shares held directly. Funds publish only their biggest companies, so a company's
 * weight through funds is "at least": whatever no source details stays in `unknown` and is never spread over the rest.
 */
export function xray(list: Holding[], funds: Fund[], profiles: Profile[]) {
  const invested = list.filter((h) => h.type !== 'efectiu' && h.value > 0);
  const total = invested.reduce((s, h) => s + h.value, 0);
  const of = (h: Holding) => (h.ticker ? undefined : funds.find((f) => f.item === h.name));
  const products = invested.filter((h) => !h.ticker).map((h) => ({ h, f: of(h) }));
  // A bitcoin product has no companies, sectors or countries: it only counts in the total and in the costs.
  const inner = products.filter(({ h, f }) => h.type === 'fons' || !!f?.companies.length);

  const map = new Map<string, CompanyExposure>(), byName = new Map<string, string>();
  for (const h of invested) if (h.ticker) {
    map.set(h.ticker, { key: h.ticker, name: h.name, ticker: h.ticker, direct: h.value, through: 0, total: 0, share: 0, parts: [] });
    byName.set(norm(h.name), h.ticker);
  }
  for (const { h, f } of inner) for (const c of f?.companies ?? []) {
    const key = c.ticker && map.has(c.ticker) ? c.ticker : byName.get(norm(c.name)) ?? c.ticker ?? norm(c.name);
    const e = map.get(key) ?? { key, name: c.name, ...(c.ticker && { ticker: c.ticker }), direct: 0, through: 0, total: 0, share: 0, parts: [] };
    const value = (h.value * c.pct) / 100;
    e.through += value;
    e.parts.push({ fund: h.name, value, pct: c.pct });
    map.set(key, e);
    byName.set(norm(c.name), key);
  }
  const companies = [...map.values()].map((e) => ({ ...e, total: e.direct + e.through, share: total > 0 ? ((e.direct + e.through) / total) * 100 : 0 })).sort((a, b) => b.total - a.total);

  const base = invested.filter((h) => h.ticker).reduce((s, h) => s + h.value, 0) + inner.reduce((s, x) => s + x.h.value, 0);
  const slices = <T extends string>(direct: (t: string) => T | undefined, inside: (f: Fund) => { id: T; pct: number }[]) => {
    const sum = new Map<T, number>(), add = (id: T, v: number) => sum.set(id, (sum.get(id) ?? 0) + v);
    for (const h of invested) if (h.ticker) { const id = direct(h.ticker); if (id) add(id, h.value); }
    for (const { h, f } of inner) for (const x of f ? inside(f) : []) add(x.id, (h.value * x.pct) / 100);
    const known = [...sum.values()].reduce((s, v) => s + v, 0);
    return { items: [...sum].map(([id, value]): Slice<T> => ({ id, value, share: (value / base) * 100 })).sort((a, b) => b.value - a.value), unknown: Math.max(0, base - known), base };
  };
  const profile = (t: string) => profiles.find((p) => p.ticker === t);

  const costs = products.map(({ h, f }) => ({ name: h.name, value: h.value, ter: f?.ter ?? null, year: f?.ter != null ? (h.value * f.ter) / 100 : null }));
  const priced = costs.filter((c) => c.ter !== null), pricedValue = priced.reduce((s, c) => s + c.value, 0), year = priced.reduce((s, c) => s + c.year!, 0);

  const pairs: { a: string; b: string; pct: number }[] = [];
  inner.forEach((x, i) => inner.slice(i + 1).forEach((y) => {
    if (!x.f?.companies.length || !y.f?.companies.length) return;
    const other = new Map(y.f.companies.map((c) => [c.ticker ?? norm(c.name), c.pct]));
    pairs.push({ a: x.h.name, b: y.h.name, pct: x.f.companies.reduce((s, c) => s + Math.min(c.pct, other.get(c.ticker ?? norm(c.name)) ?? 0), 0) });
  }));

  const fundValue = inner.reduce((s, x) => s + x.h.value, 0);
  return {
    total, companies,
    /** Companies held directly that are also inside a fund */
    overlap: companies.filter((c) => c.direct > 0 && c.through > 0),
    /** % that two funds share, counting only the companies both publish: at least this much */
    pairs: pairs.filter((p) => p.pct > 0).sort((a, b) => b.pct - a.pct),
    sectors: slices<Sector>((t) => profile(t)?.sector, (f) => f.sectors.map((s) => ({ id: s.sector, pct: s.pct }))),
    countries: slices<string>((t) => profile(t)?.country, (f) => f.countries.map((c) => ({ id: c.country, pct: c.pct }))),
    costs: { items: costs, year, ter: pricedValue > 0 ? (year / pricedValue) * 100 : null },
    /** % of the money in funds whose companies are named by the source */
    coverage: fundValue > 0 ? (inner.reduce((s, { h, f }) => s + h.value * Math.min(100, (f?.companies ?? []).reduce((t, c) => t + c.pct, 0)), 0) / fundValue) : 0,
    missing: products.filter((p) => !p.f).map((p) => p.h.name),
    noProfile: invested.filter((h) => h.ticker && !profile(h.ticker)).map((h) => h.ticker!),
  };
}
