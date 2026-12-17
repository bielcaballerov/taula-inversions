import { useState } from 'react';
import { changeOver, daysBetween, groupHoldings, holdings, tickerSeries, totals, STALE_DAYS, type Account, type Holding } from '@inversions/shared';
import type { Data } from '../data';
import { AccountDialog } from '../AccountDialog';
import { holdingColors, HoldingAvatar, TYPES } from '../brand';
import { Badge, Card, PERIODS, Periods, Tabs, TopBar, type Period } from '../ui';
import { ViewSelect, type ViewProps } from '../views';
import { dmy, eur, num, signedEur, tone } from '../format';

export const CarteraTabs = ({ current }: { current: string }) => <Tabs label="Cartera" current={current} items={[['#/cartera', 'Posicions'], ['#/seguiment', 'En seguiment'], ['#/moviments', 'Moviments']]} />;

/** A holding in a list: shares open their page, everything else opens the account to edit it. */
export function HoldingRow({ h, color, onEdit, change }: { h: Holding; color: string; onEdit: () => void; change?: { pct: number; eur: number } | null }) {
  const gain = h.priced && h.invested ? { eur: h.value - h.invested, pct: (h.value / h.invested - 1) * 100 } : null;
  const g = change === undefined ? gain : change;
  const inner = (
    <>
      <HoldingAvatar h={h} color={color} />
      <span className="row-main"><span className="name">{h.name}</span><span className="sub">{h.ticker ? `${num(h.shares!)} × ${h.price ? eur(h.price) : 'sense preu'}` : h.type === 'efectiu' ? 'Efectiu' : h.invested === null ? 'Falta què hi has posat' : `Posat ${eur(h.invested)}`}</span></span>
      <span className="row-end"><span className="name">{h.priced ? eur(h.value) : 'Sense preu'}</span>
        {g ? <span className={`sub ${tone(g.eur)}`}>{signedEur(g.eur)} <Badge v={g.pct} /></span> : change === null && h.type !== 'efectiu' ? <span className="sub">Sense historial</span> : null}</span>
    </>
  );
  return h.ticker ? <a className="row" href={`#/empresa/${encodeURIComponent(h.ticker)}`}>{inner}</a> : <button className="row" onClick={onEdit}>{inner}</button>;
}

export function Cartera({ data, full, picked, onPick, today, put }: ViewProps & { data: Data; /** Uncut: the only accounts that may be edited */ full: Data; today: string; put: (k: 'accounts', a: Account[]) => Promise<void> }) {
  const [editing, setEditing] = useState<Account | null>(null);
  const [period, setPeriod] = useState<Period>('Màx');
  const list = holdings(data.accounts, data.owned, data.prices);
  const color = holdingColors(holdings(full.accounts, full.owned, full.prices));
  const change = (h: Holding) => {
    if (period === 'Màx') return undefined;
    if (!h.ticker) return null;
    const c = changeOver(tickerSeries(h.ticker, data.daily, data.prices), today, PERIODS[period]!);
    return c && { pct: c.pct, eur: (c.to.v - c.from.v) * h.shares! };
  };
  const priced = list.filter((h) => h.ticker && h.priced).map((h) => data.prices.find((p) => p.ticker === h.ticker)!);
  return (
    <>
      <TopBar title="Cartera"><ViewSelect data={full} picked={picked} onPick={onPick} /></TopBar>
      <CarteraTabs current="#/cartera" />
      <Periods value={period} onChange={setPeriod} />
      {period !== 'Màx' && <p className="chart-note">Canvi del preu de cada acció en aquest període, o des del primer preu guardat si n'hi ha menys.</p>}
      {list.length === 0 && <p className="muted">{data === full ? 'Encara no hi ha res. Registra la primera compra amb el botó +.' : 'No hi ha res en aquesta vista.'}</p>}
      <div className="columns">
        {groupHoldings(list, (h) => h.type).map((g) => {
          const type = g.id as keyof typeof TYPES, t = totals(g.items);
          const stale = [...new Set(g.items.map((h) => h.accountId))].map((id) => data.accounts.find((a) => a.id === id)).filter((a): a is Account => !!a && type !== 'accions' && daysBetween(a.asOf, today) > STALE_DAYS);
          return (
            <Card key={g.id} title={TYPES[type].label} aside={<span className="head-total"><b>{eur(g.value)}</b>{period === 'Màx' && t.pct !== null && <Badge v={t.pct} />}</span>}
              note={stale.length ? <span className="warn">Dades del {dmy(stale[0]!.asOf)}. Toca una fila per actualitzar-les.</span>
                : type === 'accions' && priced.length ? `Preus del ${[...new Set(priced.map((p) => dmy(p.asOf)))].join(', ')}. Font: ${[...new Set(priced.map((p) => p.source))].join(', ')}.` : undefined}>
              {g.items.map((h) => <HoldingRow key={h.id} h={h} color={color(h.id)} change={change(h)} onEdit={() => setEditing(full.accounts.find((a) => a.id === h.accountId) ?? null)} />)}
            </Card>
          );
        })}
      </div>
      {editing && <AccountDialog account={editing} onClose={() => setEditing(null)} onSave={(a) => put('accounts', [a])} />}
    </>
  );
}
