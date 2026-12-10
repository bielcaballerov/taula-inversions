import { useState } from 'react';
import { changeOver, daysBetween, periodSlice, tickerSeries, type Opportunity, type SeriesPoint } from '@inversions/shared';
import type { Data } from '../data';
import { Chart } from '../Chart';
import { Sparkline } from '../Sparkline';
import { PERIODS, type Period } from './Inici';
import { safeHref } from './Noticies';
import { dayMonth, dmy, eur, pct, tone } from '../format';

export function Seguiment({ data, today, follow }: { data: Data; today: string; follow: (w: { ticker: string; company: string; size?: string; sector?: string; why?: string }) => Promise<void> }) {
  const watch = [...data.watch].sort((a, b) => a.company.localeCompare(b.company));
  const [selected, setSelected] = useState<string | null>(null);
  const [unit, setUnit] = useState<'pct' | 'eur'>('pct');
  const [period, setPeriod] = useState<Period>('Màx');
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Default to the first company that has something to draw.
  const current = watch.find((w) => w.ticker === selected) ?? watch.find((w) => tickerSeries(w.ticker, data.history, data.prices).length > 1) ?? watch[0];
  const raw = current ? periodSlice(tickerSeries(current.ticker, data.history, data.prices), today, PERIODS[period]) : [];
  const base = raw[0]?.v;
  const series = unit === 'pct' && base ? raw.map((p) => ({ d: p.d, v: (p.v / base - 1) * 100 })) : raw;
  const last = series.at(-1);
  const shown = scrub ?? last;
  const fmt = (v: number) => (unit === 'pct' ? pct(v) : eur(v));
  const lineTone = raw.length > 1 ? tone(raw.at(-1)!.v - raw[0]!.v) : '';

  const followed = new Set(data.watch.map((w) => w.ticker));
  const opportunities = data.opportunities.filter((o) => daysBetween(o.date, today) <= 30).sort((a, b) => b.date.localeCompare(a.date));
  const onFollow = async (o: Opportunity) => {
    setBusy(o.id);
    try { await follow({ ticker: o.ticker, company: o.company, size: o.size, sector: o.sector, why: o.why }); } finally { setBusy(null); }
  };

  return (
    <>
      <div className="topbar"><span className="title">Seguiment</span></div>

      {current ? (
        <>
          <div className="chips scroll" role="group" aria-label="Empresa del gràfic">
            {watch.map((w) => (
              <button key={w.ticker} className="chip" aria-pressed={w.ticker === current.ticker} onClick={() => { setSelected(w.ticker); setScrub(null); }}>{w.company}</button>
            ))}
          </div>

          <div className="figure">
            <span className="label">{current.company === current.ticker ? current.ticker : `${current.company} · ${current.ticker}`}</span>
            <span className={shown ? 'value' : 'value empty'}>{shown ? fmt(shown.v) : 'Encara sense preu'}</span>
            <span className="change muted">
              {shown ? (unit === 'pct' ? `${scrub ? `el ${dayMonth(scrub.d)}` : 'avui'}, respecte al ${dayMonth(raw[0]!.d)}` : `${scrub ? 'Tancament del' : 'Preu del'} ${dayMonth(shown.d)}`) : 'Claude n\'actualitza el preu amb /cartera.'}
            </span>
          </div>

          <div className="chart-block">
            <Chart points={series} tone={lineTone as 'gain' | 'loss' | ''} baseline={unit === 'pct' ? 0 : undefined} height={170} onScrub={setScrub}
              label={`Tendència de ${current.company}${last ? `: ${fmt(last.v)}` : ''}.`} />
            <div className="periods" role="group" aria-label="Període del gràfic">
              {(Object.keys(PERIODS) as Period[]).map((p) => <button key={p} className="pill" aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>)}
            </div>
            <div style={{ padding: '0 20px' }}>
              <div className="toggle" role="group" aria-label="Unitat">
                <button aria-pressed={unit === 'pct'} onClick={() => setUnit('pct')}>%</button>
                <button aria-pressed={unit === 'eur'} onClick={() => setUnit('eur')}>€</button>
              </div>
            </div>
          </div>
        </>
      ) : <p className="muted">Encara no segueixes cap empresa. Pots seguir-ne des de les notícies de mercat o des de les oportunitats.</p>}

      {watch.length > 0 && (
        <section className="section" aria-labelledby="h-watch">
          <div className="section-head"><h2 id="h-watch">Empreses que segueixes</h2></div>
          {watch.map((w) => {
            const s = tickerSeries(w.ticker, data.history, data.prices);
            const ch = changeOver(s, today, 30);
            const latest = s.at(-1); // current price, or the last saved close
            return (
              <button key={w.ticker} className="row" onClick={() => { setSelected(w.ticker); setScrub(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                aria-label={`${w.company}: ${latest ? eur(latest.v) : 'sense preu'}${ch ? `, ${pct(ch.pct)} des del ${dayMonth(ch.from.d)}` : ''}. Mostra al gràfic.`}>
                <span className="avatar" aria-hidden="true" style={{ letterSpacing: '-0.02em' }}>{w.ticker.slice(0, 4)}</span>
                <span className="row-main">
                  <span className="name">{w.company}</span>
                  <span className="sub">{w.why || [w.size, w.sector].filter(Boolean).join(' · ') || `Seguida des del ${dayMonth(w.addedAt)}`}</span>
                </span>
                <Sparkline points={periodSlice(s, today, 30)} tone={ch ? tone(ch.pct) : ''} />
                <span className="row-end">
                  <span className="name">{latest ? eur(latest.v) : 'Sense preu'}</span>
                  <span className={`sub ${ch ? tone(ch.pct) : ''}`}>{ch ? `${pct(ch.pct)} des del ${dayMonth(ch.from.d)}` : latest ? `Preu del ${dayMonth(latest.d)}` : '—'}</span>
                </span>
              </button>
            );
          })}
        </section>
      )}

      <section className="section" aria-labelledby="h-opp">
        <div className="section-head"><h2 id="h-opp">Oportunitats per seguir</h2></div>
        <p className="detail" style={{ marginBottom: 6 }}>Suggeriments per estudiar, no per comprar. Cap empresa és una aposta segura.</p>
        {opportunities.length === 0 && <p className="muted">Claude en suggereix quan fas servir /noticies-borsa.</p>}
        {opportunities.map((o) => (
          <article key={o.id} className="news">
            <span className="avatar" aria-hidden="true" style={{ letterSpacing: '-0.02em' }}>{o.ticker.slice(0, 4)}</span>
            <div className="news-body">
              <span className="t">{o.company} · {o.ticker}</span>
              <span className="sub muted" style={{ fontSize: 13 }}>{o.size} · {o.sector} · {dayMonth(o.date)}</span>
              <p>{o.what}</p>
              <span className="detail"><b>Per què seguir-la:</b> {o.why}<br /><b>Què vigilar:</b> {o.watchFor}<br /><b>Risc:</b> {o.risk}</span>
              <span className="news-meta">{safeHref(o.url) && <a className="tap" href={safeHref(o.url)} target="_blank" rel="noreferrer">Font</a>}</span>
              {followed.has(o.ticker)
                ? <span className="detail">La segueixes</span>
                : <button className="btn small" disabled={busy === o.id} onClick={() => onFollow(o)}>Seguir {o.company}</button>}
            </div>
          </article>
        ))}
      </section>

      {data.discarded.length > 0 && (
        <section className="section" aria-labelledby="h-disc">
          <div className="section-head"><h2 id="h-disc">Descartades</h2></div>
          {[...data.discarded].sort((a, b) => b.date.localeCompare(a.date)).map((d) => (
            <div key={d.ticker} className="news">
              <span className="avatar" aria-hidden="true" style={{ letterSpacing: '-0.02em' }}>{d.ticker.slice(0, 4)}</span>
              <div className="news-body">
                <span className="t">{d.company} · {d.ticker}</span>
                <span className="detail"><b>Per què:</b> {d.reason}<br /><b>Tornar-hi a mirar si:</b> {d.comebackIf}</span>
                <span className="sub muted" style={{ fontSize: 13 }}>Descartada el {dmy(d.date)}</span>
              </div>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
