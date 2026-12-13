import { Mark } from '../icons';
import { useState } from 'react';
import {
  accountValue, alerts, daysBetween, goalMonths, netWorth, netWorthSeries, periodSlice, positions, STALE_DAYS,
  type Account, type SeriesPoint,
} from '@inversions/shared';
import type { Data } from '../data';
import { Chart } from '../Chart';
import { AccountDialog } from '../AccountDialog';
import { IconAlert } from '../icons';
import { dayMonth, dmy, duration, eur, initials, pct, signedEur, tone, weekdayDay } from '../format';

export const PERIODS = { '1S': 7, '1M': 30, '3M': 91, '1A': 365, 'Màx': null } as const;
export type Period = keyof typeof PERIODS;
const SINCE: Record<Period, string> = { '1S': 'en 1 setmana', '1M': 'en 1 mes', '3M': 'en 3 mesos', '1A': 'en 1 any', 'Màx': 'des de la primera compra' };

const AVATAR: Record<Account['type'], { background: string; color: string }> = {
  accions: { background: 'var(--inverse-bg)', color: 'var(--inverse-text)' },
  fons: { background: 'var(--fund-bg)', color: 'var(--fund-text)' },
  cripto: { background: 'var(--rumor-bg)', color: 'var(--rumor-text)' },
  altres: { background: 'var(--surface)', color: 'var(--text)' },
};

export function Inici({ data, today, put, status }: { data: Data; today: string; put: (k: 'accounts', a: Account[]) => Promise<void>; status: string }) {
  const [period, setPeriod] = useState<Period>('Màx');
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const [editing, setEditing] = useState<Account | null>(null);
  const { accounts, purchases, prices, history, plan, news } = data;
  const cfg = data.config[0];

  const total = netWorth(accounts, purchases, prices);
  const slice = periodSlice(netWorthSeries(accounts, purchases, prices, history, today), today, PERIODS[period]);
  const start = slice[0]?.v ?? total;
  const change = (scrub?.v ?? total) - start;
  const monthly = accounts.reduce((a, x) => a + x.monthly, 0);

  const upcoming = [
    ...(cfg?.events ?? []).filter((e) => e.date >= today).map((e) => ({ date: e.date, when: weekdayDay(e.date) + (e.time ? ` · ${e.time}` : ''), what: e.label, mine: false })),
    ...plan.filter((t) => t.status === 'Pendent' && t.fromDate).map((t) => ({
      date: t.fromDate!, when: t.fromDate! < today ? `Des del ${dayMonth(t.fromDate!)}` : weekdayDay(t.fromDate!),
      what: `Tram ${t.company} ${t.tranche} · ${eur(t.amount)}`, mine: true,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);

  const myNews = news.filter((n) => n.scope === 'cartera').sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? ''))).slice(0, 3);
  const warnings = cfg ? alerts({ accounts, purchases, prices, plan, config: cfg, today }) : [];

  return (
    <>
      <div className="topbar">
        <span className="title home-title"><Mark />Inversions</span>
        {status !== 'live' && <span className="status" role="status">{status === 'offline' ? 'Sense connexió · dades guardades' : status === 'loading' ? 'Carregant…' : "No s'han pogut carregar les dades"}</span>}
      </div>

      <div className="figure">
        <span className="label">Patrimoni invertit</span>
        <span className="value">{eur(scrub?.v ?? total)}</span>
        <span className={`change ${tone(change)}`}>
          {signedEur(change)}{start ? ` · ${pct((change / start) * 100)}` : ''} {scrub ? `fins al ${dayMonth(scrub.d)}` : SINCE[period]}
        </span>
      </div>

      <div className="chart-block">
        <Chart points={slice} tone={tone(slice.length ? slice.at(-1)!.v - start : 0) as 'gain' | 'loss' | ''} onScrub={setScrub}
          label={`Evolució del patrimoni ${SINCE[period]}: de ${eur(start)} a ${eur(total)}.`} />
        <div className="periods" role="group" aria-label="Període del gràfic">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <button key={p} className="pill" aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>
          ))}
        </div>
        <p className="chart-note">Només es mouen les accions: els fons i el bitcoin encara no tenen historial. Les aportacions no compten com a guany.</p>
      </div>

      {warnings.length > 0 && (
        <div className="alert" role="note">
          <IconAlert />
          <ul>{warnings.map((w) => <li key={w.message}>{w.message}</li>)}</ul>
        </div>
      )}

      {cfg && (
        <Goal name={`Objectiu ${eur(cfg.goals.netWorth).replace(',00', '')}`} current={total} target={cfg.goals.netWorth}
          note={monthly > 0
            ? `Al ritme de ${eur(monthly)}/mes, sense comptar rendiments: uns ${duration(goalMonths(cfg.goals.netWorth, total, monthly)!)}.`
            : 'Sense aportacions mensuals no es pot estimar quan hi arribaràs.'} />
      )}
      {cfg?.goals.g2name && cfg.goals.g2target && (() => {
        const acc = accounts.find((a) => a.id === cfg.goals.g2acc);
        const current = acc ? accountValue(acc, purchases, prices) : total;
        return <Goal name={`${cfg.goals.g2name} · ${eur(cfg.goals.g2target)}`} current={current} target={cfg.goals.g2target}
          note={`${acc ? `Compte: ${acc.name}. ` : ''}${cfg.goals.g2date ? `Data objectiu: ${dmy(cfg.goals.g2date)}.` : ''}`} />;
      })()}

      <section className="section" aria-labelledby="h-accounts">
        <div className="section-head"><h2 id="h-accounts">Comptes</h2><span className="muted" style={{ fontSize: 14 }}>Toca per editar</span></div>
        {accounts.map((a) => {
          const value = accountValue(a, purchases, prices);
          const stale = daysBetween(a.asOf, today) > STALE_DAYS;
          let ret: number | null = null, sub: string;
          if (a.type === 'accions') {
            const pos = positions(purchases, prices, a.id);
            const inv = pos.reduce((s, p) => s + p.invested, 0), pl = pos.reduce((s, p) => s + (p.pl ?? 0), 0);
            if (inv) ret = (pl / inv) * 100;
            sub = `${pos.length} ${pos.length === 1 ? 'acció' : 'accions'} · ${eur(a.cash)} disponibles`;
          } else {
            const known = a.items.filter((i) => i.invested !== null);
            const inv = known.reduce((s, i) => s + i.invested!, 0);
            if (inv) ret = ((known.reduce((s, i) => s + i.value, 0) - inv) / inv) * 100;
            sub = a.type === 'fons' ? `${a.items.length} fons · ${eur(a.monthly)}/mes` : `${eur(a.monthly)}/mes`;
          }
          return (
            <button key={a.id} className="row" onClick={() => setEditing(a)} aria-label={`Editar ${a.name}`}>
              <span className="avatar" style={AVATAR[a.type]} aria-hidden="true">{initials(a.name)}</span>
              <span className="row-main">
                <span className="name">{a.name}</span>
                <span className={stale ? 'sub warn' : 'sub'}>{stale ? `Dades del ${dmy(a.asOf)} · cal actualitzar-les` : sub}</span>
              </span>
              <span className="row-end">
                <span className="name">{eur(value)}</span>
                {ret !== null ? <span className={`sub ${tone(ret)}`}>{pct(ret)}</span> : <span className="sub">{eur(a.monthly)}/mes</span>}
              </span>
            </button>
          );
        })}
      </section>

      {upcoming.length > 0 && (
        <section className="section" aria-labelledby="h-up">
          <div className="section-head"><h2 id="h-up">Properament</h2></div>
          <div className="upcoming" tabIndex={0} aria-label="Propers esdeveniments i trams">
            {upcoming.map((u) => (
              <div key={u.date + u.what} className={u.mine ? 'up-card mine' : 'up-card'}>
                <span className="when">{u.when}</span><span className="what">{u.what}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {myNews.length > 0 && (
        <section className="section" aria-labelledby="h-news">
          <div className="section-head"><h2 id="h-news">Notícies de les teves empreses</h2></div>
          {myNews.map((n) => (
            <a key={n.id} className="news" href={n.url} target="_blank" rel="noreferrer">
              <span className={`dot ${n.impact}`} aria-hidden="true" />
              <span className="row-main">
                <span className="t">{n.rumor && <span className="tag rumor">Rumor</span>}{n.title}</span>
                <span className="sub muted" style={{ fontSize: 13 }}>{n.company} · {n.source} · {dayMonth(n.date)} · impacte {n.impact}</span>
              </span>
            </a>
          ))}
        </section>
      )}

      {editing && <AccountDialog account={editing} onClose={() => setEditing(null)} onSave={(a) => put('accounts', [a])} />}
    </>
  );
}

function Goal({ name, current, target, note }: { name: string; current: number; target: number; note: string }) {
  const p = Math.min(100, (current / target) * 100);
  return (
    <div className="card">
      <div className="card-head"><strong>{name}</strong><span className="muted">{pct(p, false)}</span></div>
      <div className="bar" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} aria-label={name}><div style={{ width: `${p}%` }} /></div>
      {note && <p>{note}</p>}
    </div>
  );
}
