import { useState } from 'react';
import { changeOver, daysBetween, periodSlice, tickerSeries, type Opportunity } from '@inversions/shared';
import type { Data } from '../data';
import { TickerAvatar } from '../brand';
import { Sparkline } from '../Sparkline';
import { Badge, Card, TopBar } from '../ui';
import { CarteraTabs } from './Cartera';
import { safeHref } from './Noticies';
import { dayMonth, dmy, eur, tone } from '../format';

export function Seguiment({ data, today, follow }: { data: Data; today: string; follow: (w: { ticker: string; company: string; size?: string; sector?: string; why?: string }) => Promise<void> }) {
  // Older entries were saved with the ticker as name: the news usually know the real one.
  const nameOf = (t: string, c: string) => (c !== t ? c : data.news.find((n) => n.ticker === t && n.company !== t)?.company ?? c);
  const watch = data.watch.map((w) => ({ ...w, company: nameOf(w.ticker, w.company) })).sort((a, b) => a.company.localeCompare(b.company));
  const [busy, setBusy] = useState<string | null>(null);
  const followed = new Set(data.watch.map((w) => w.ticker));
  const opportunities = data.opportunities.filter((o) => daysBetween(o.date, today) <= 30).sort((a, b) => b.date.localeCompare(a.date));
  const onFollow = async (o: Opportunity) => {
    setBusy(o.id);
    try { await follow({ ticker: o.ticker, company: o.company, size: o.size, sector: o.sector, why: o.why }); } finally { setBusy(null); }
  };

  return (
    <>
      <TopBar title="Cartera" />
      <CarteraTabs current="#/seguiment" />
      <div className="split">
      <div className="stack">
      <Card title="Empreses que segueixes" aside={<span className="muted small">Últims 30 dies</span>}>
        {watch.length === 0 && <p className="muted">Encara no segueixes cap empresa. Pots seguir-ne des de les notícies de mercat o des de les oportunitats.</p>}
        {watch.map((w) => {
          const s = tickerSeries(w.ticker, data.history, data.prices), ch = changeOver(s, today, 30), latest = s.at(-1);
          return (
            <a key={w.ticker} className="row" href={`#/empresa/${encodeURIComponent(w.ticker)}`}>
              <TickerAvatar ticker={w.ticker} />
              <span className="row-main"><span className="name">{w.company}</span><span className="sub one-line">{w.company !== w.ticker ? w.ticker : `Des del ${dayMonth(w.addedAt)}`}</span></span>
              <Sparkline points={periodSlice(s, today, 30)} tone={ch ? tone(ch.pct) : ''} />
              <span className="row-end"><span className="name">{latest ? eur(latest.v) : 'Sense preu'}</span>{ch ? <Badge v={ch.pct} /> : latest && <span className="sub">{dayMonth(latest.d)}</span>}</span>
            </a>
          );
        })}
      </Card>
      </div>
      <div className="stack">
      <section className="section" aria-labelledby="h-opp">
        <div className="section-head"><h2 id="h-opp">Oportunitats per seguir</h2></div>
        <p className="detail" style={{ marginBottom: 6 }}>Suggeriments per estudiar, no per comprar. Cap empresa és una aposta segura.</p>
        {opportunities.length === 0 && <p className="muted">Claude en suggereix quan fas servir /noticies-borsa.</p>}
        {opportunities.map((o) => (
          <article key={o.id} className="news">
            <TickerAvatar ticker={o.ticker} />
            <div className="news-body">
              <span className="t">{o.company} ({o.ticker})</span>
              <span className="sub muted" style={{ fontSize: 13 }}>{o.size}, {o.sector}, {dayMonth(o.date)}</span>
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
              <TickerAvatar ticker={d.ticker} />
              <div className="news-body">
                <span className="t">{d.company} ({d.ticker})</span>
                <span className="detail"><b>Per què:</b> {d.reason}<br /><b>Tornar-hi a mirar si:</b> {d.comebackIf}</span>
                <span className="sub muted" style={{ fontSize: 13 }}>Descartada el {dmy(d.date)}</span>
              </div>
            </div>
          ))}
        </section>
      )}
      </div>
      </div>
    </>
  );
}
