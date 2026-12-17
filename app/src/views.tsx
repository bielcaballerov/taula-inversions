import { allTags, dailyHistory, filterPortfolio, openLots, type View } from '@inversions/shared';
import type { Data } from './data';
import { ChevronDown } from 'lucide-react';

// What is picked is a way of looking, so it stays on this device: '' (all), 'a:<account>', 't:<tag>' or 'v:<saved view>'.
const KEY = 'inversions:view';
export const getPicked = () => localStorage.getItem(KEY) ?? '';
export const savePicked = (v: string) => (v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY));

const EMPTY = { accounts: [], tags: [] };
export function resolveView(data: Data, picked: string): Pick<View, 'accounts' | 'tags'> {
  const id = picked.slice(2);
  if (picked.startsWith('a:') && data.accounts.some((a) => a.id === id)) return { accounts: [id], tags: [] };
  if (picked.startsWith('t:') && allTags(data.notes).some((t) => t.toLowerCase() === id.toLowerCase())) return { accounts: [], tags: [id] };
  return (picked.startsWith('v:') && data.views.find((v) => v.id === id)) || EMPTY; // deleted since: show everything
}
export const isFiltered = (v: Pick<View, 'accounts' | 'tags'>) => v.accounts.length + v.tags.length > 0;

/** The data a view shows. Never save its accounts: they come out cut. */
export function viewData(data: Data, picked: string): Data {
  const view = resolveView(data, picked);
  if (!isFiltered(view)) return data;
  const cut = filterPortfolio(data, view);
  return { ...cut, owned: openLots(cut.purchases, cut.movements), daily: dailyHistory(data.history, data.closes) };
}

export interface ViewProps { picked: string; onPick: (v: string) => void }
export function ViewSelect({ data, picked, onPick }: ViewProps & { data: Data }) {
  const tags = allTags(data.notes), value = isFiltered(resolveView(data, picked)) ? picked : '';
  return (
    <span className="select view-select">
      <select aria-label="Què es mostra" value={value} onChange={(e) => (e.target.value === 'edit' ? (location.hash = '#/organitza') : onPick(e.target.value))}>
        <option value="">Tota la cartera</option>
        {data.views.length > 0 && <optgroup label="Vistes desades">{data.views.map((v) => <option key={v.id} value={`v:${v.id}`}>{v.name}</option>)}</optgroup>}
        {data.accounts.length > 1 && <optgroup label="Comptes">{data.accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>}
        {tags.length > 0 && <optgroup label="Etiquetes">{tags.map((t) => <option key={t} value={`t:${t}`}>{t}</option>)}</optgroup>}
        <option value="edit">Etiquetes i vistes…</option>
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}
