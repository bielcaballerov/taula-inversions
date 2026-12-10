import { useState } from 'react';
import { alerts, performanceSeries, positions, DEFAULT_ACCOUNT, type SeriesPoint } from '@inversions/shared';
import type { Data } from '../data';
import { Chart } from '../Chart';
import { IconAlert } from '../icons';
import { dayMonth, eur, num, pct, signedEur, tone } from '../format';

export function Cartera({ data, today }: { data: Data; today: string }) {
  const stockAccounts = data.accounts.filter((a) => a.type === 'accions');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const cfg = data.config[0];

  const purchases = accountId ? data.purchases.filter((p) => (p.accountId ?? DEFAULT_ACCOUNT) === accountId) : data.purchases;
  const pos = positions(purchases, data.prices).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const value = pos.reduce((s, p) => s + (p.value ?? 0), 0);
  const invested = pos.reduce((s, p) => s + p.invested, 0);
  const pl = value - invested;
  const series = performanceSeries(purchases, data.prices, data.history, today);
  const lastPct = series.at(-1)?.v ?? 0;
  const pending = data.plan.filter((t) => t.status === 'Pendent').sort((a, b) => (a.fromDate ?? '9999').localeCompare(b.fromDate ?? '9999'));
  const warnings = cfg ? alerts({ accounts: data.accounts, purchases: data.purchases, prices: data.prices, plan: data.plan, config: cfg, today })
    .filter((w) => w.kind === 'pes' || w.kind === 'tema' || w.kind === 'preu' || (w.kind === 'antic' && w.message.startsWith('El preu'))) : [];

  return (
    <>
      <div className="topbar"><span className="title">Cartera</span><a className="btn primary" href="#/compres" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', fontSize: 15 }}>Registrar compra</a></div>

      {stockAccounts.length > 1 && (
        <div className="chips" role="group" aria-label="Compte">
          <button className="chip" aria-pressed={accountId === null} onClick={() => setAccountId(null)}>Tots</button>
          {stockAccounts.map((a) => <button key={a.id} className="chip" aria-pressed={accountId === a.id} onClick={() => setAccountId(a.id)}>{a.name}</button>)}
        </div>
      )}

      <div className="figure">
        <span className="label">Valor de les accions</span>
        <span className="value">{eur(value)}</span>
        <span className={`change ${tone(scrub ? scrub.v : pl)}`}>
          {scrub ? `${pct(scrub.v)} el ${dayMonth(scrub.d)}` : `${signedEur(pl)} · ${invested ? pct((pl / invested) * 100) : '—'} des de la primera compra`}
        </span>
      </div>

      <div className="chart-block">
        <Chart points={series} tone={tone(lastPct) as 'gain' | 'loss' | ''} baseline={0} height={170} onScrub={setScrub}
          markers={[...new Set(purchases.map((p) => p.date))]}
          label={`Rendiment de les accions des de la primera compra: ${pct(lastPct)}.`} />
        <p className="chart-note">Rendiment en %. Els cercles són les teves compres; la línia de punts és el 0 %. Invertit: {eur(invested)}.</p>
      </div>

      <section className="section" aria-labelledby="h-pos">
        <div className="section-head"><h2 id="h-pos">Posicions</h2></div>
        {pos.length === 0 && <p className="muted">Encara no hi ha cap compra.</p>}
        {pos.map((p) => {
          const over = p.weight !== null && cfg && p.weight > cfg.rules.maxWeight;
          return (
            <div key={p.ticker} className="row">
              <span className="avatar" aria-hidden="true" style={{ letterSpacing: '-0.02em' }}>{p.ticker.slice(0, 4)}</span>
              <div className="row-main">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span className="name">{p.company}</span>
                  <span className="name" style={{ fontVariantNumeric: 'tabular-nums' }}>{p.value === null ? 'Sense preu' : eur(p.value)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span className="sub">{num(p.shares)} acc. · {p.price ? eur(p.price.priceEur) : '—'}</span>
                  {p.pl !== null && <span className={`sub ${tone(p.pl)}`}>{signedEur(p.pl)} · {pct(p.plPct!)}</span>}
                </div>
                {p.price && <span className="sub">Preu del {dayMonth(p.price.asOf)} · {p.price.source}</span>}
                {p.weight !== null && (
                  <div className={over ? 'weight over' : 'weight'} role="meter" aria-valuenow={Math.round(p.weight)} aria-valuemin={0} aria-valuemax={100}
                    aria-label={`Pes ${pct(p.weight, false)}${over ? `, per sobre del màxim del ${cfg!.rules.maxWeight} %` : ''}`}>
                    <div style={{ width: `${p.weight}%` }} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {warnings.length > 0 && (
        <div className="alert" role="note"><IconAlert /><ul>{warnings.map((w) => <li key={w.message}>{w.message}</li>)}</ul></div>
      )}

      {pending.length > 0 && (
        <section className="section" aria-labelledby="h-plan">
          <div className="section-head">
            <h2 id="h-plan">Pla de compres</h2>
            <a className="muted tap" style={{ fontSize: 14 }} href="#/pla">{eur(pending.reduce((s, t) => s + t.amount, 0))} pendents · Gestionar</a>
          </div>
          {pending.map((t) => {
            const [day, month] = t.fromDate ? dayMonth(t.fromDate).split(' ') : ['—', 'sense data'];
            return (
              <div key={t.id} className="row">
                <span className="plan-date"><b>{day}</b><span>{month}</span></span>
                <div className="row-main">
                  <span className="name" style={{ fontSize: 15 }}>{t.company} · tram {t.tranche}</span>
                  <span className="sub">{t.condition}</span>
                </div>
                <span className="name" style={{ fontSize: 15 }}>{eur(t.amount)}</span>
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
