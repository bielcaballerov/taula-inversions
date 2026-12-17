import { DEFAULT_ACCOUNT } from './calc';
import type { Account, Movement, Note, PlanTranche, Purchase, View } from './schemas';

/** Tags as the user types them, without repeats: "Llarg termini" and "llarg termini" are the same. */
export function cleanTags(tags: string[]): string[] {
  const seen = new Map<string, string>();
  for (const t of tags.map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) if (!seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  return [...seen.values()];
}
export const allTags = (notes: Note[]) => cleanTags(notes.flatMap((n) => n.tags)).sort((a, b) => a.localeCompare(b, 'ca'));

export interface Portfolio { accounts: Account[]; purchases: Purchase[]; movements: Movement[]; plan: PlanTranche[]; notes: Note[] }
/**
 * The part of the portfolio a view shows. No accounts means all of them; with tags, only what carries any of them, and no
 * cash. For reading only: the accounts come out cut, so never save them back.
 */
export function filterPortfolio<P extends Portfolio>(p: P, view: Pick<View, 'accounts' | 'tags'>): P {
  if (!view.accounts.length && !view.tags.length) return p;
  const tags = new Set(view.tags.map((t) => t.toLowerCase()));
  const inAccount = (id: string | undefined) => !view.accounts.length || view.accounts.includes(id ?? DEFAULT_ACCOUNT);
  const tagged = new Set(p.notes.filter((n) => n.tags.some((t) => tags.has(t.toLowerCase()))).map((n) => n.id));
  const has = (key: string) => !tags.size || tagged.has(key);
  return {
    ...p,
    accounts: p.accounts.filter((a) => inAccount(a.id)).map((a) => (tags.size ? { ...a, cash: 0, items: a.items.filter((i) => has(i.name)) } : a)),
    purchases: p.purchases.filter((x) => inAccount(x.accountId) && has(x.ticker)),
    movements: p.movements.filter((m) => inAccount(m.accountId) && has(m.type === 'aportacio' ? m.item : m.ticker)),
    plan: p.plan.filter((t) => has(t.ticker)),
  };
}
