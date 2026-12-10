import { useState } from 'react';
import { daysBetween, type NewsItem } from '@inversions/shared';
import type { Data } from '../data';
import { dayMonth, weekdayDay } from '../format';

const FILTERS = [
  { key: 'totes', label: 'Totes' },
  { key: 'cartera', label: 'Les meves accions' },
  { key: 'seguiment', label: 'Seguiment' },
  { key: 'mercat', label: 'Mercat' },
] as const;
type Filter = (typeof FILTERS)[number]['key'];

const IMPACT: Record<NewsItem['impact'], string> = { positiu: 'Impacte positiu', negatiu: 'Impacte negatiu', incert: 'Impacte incert' };

/** Only http(s) links reach an href (the schema already enforces it; this guards cached or older data). */
export const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? u : undefined);

export function Noticies({ data, today, follow }: { data: Data; today: string; follow: (w: { ticker: string; company: string; size?: string; sector?: string; why?: string }) => Promise<void> }) {
  const [filter, setFilter] = useState<Filter>('totes');
  const [busy, setBusy] = useState<string | null>(null);
  const followed = new Set(data.watch.map((w) => w.ticker));
  const owned = new Set(data.purchases.map((p) => p.ticker));

  const items = data.news
    .filter((n) => filter === 'totes' || n.scope === filter)
    .sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));
  const days = [...new Set(items.map((n) => n.date))];
  const dayLabel = (d: string) => { const ago = daysBetween(d, today); return ago === 0 ? 'Avui' : ago === 1 ? 'Ahir' : weekdayDay(d); };

  const events = (data.config[0]?.events ?? []).filter((e) => e.date >= today).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const toStudy = data.opportunities.filter((o) => daysBetween(o.date, today) <= 30 && !followed.has(o.ticker)).slice(0, 5);

  const onFollow = async (n: NewsItem) => {
    setBusy(n.id);
    try { await follow({ ticker: n.ticker, company: n.company, size: n.size, sector: n.sector, why: n.why }); } finally { setBusy(null); }
  };

  return (
    <>
      <div className="topbar"><span className="title">Notícies</span></div>

      <p className="note">
        Ningú pot saber per endavant què pujarà. El que no està confirmat per una font fiable porta l'etiqueta <b>Rumor</b>.
        Davant d'una notícia molt viral, val la pena esperar 24 hores abans de decidir res. Desconfia de promeses de multiplicar diners, grups de WhatsApp o Telegram i presses.
      </p>

      <div className="chips scroll" role="group" aria-label="Filtre de notícies">
        {FILTERS.map((f) => <button key={f.key} className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>)}
      </div>

      <section className="section" aria-label="Notícies">
        {items.length === 0 && <p className="muted">Encara no hi ha notícies{filter === 'totes' ? '' : ' en aquest filtre'}. Les afegeix Claude quan fas servir /noticies-borsa.</p>}
        {days.map((d) => (
          <div key={d}>
            <h2 className="day-head">{dayLabel(d)}</h2>
            {items.filter((n) => n.date === d).map((n) => (
              <article key={n.id} className="news">
                <span className={`dot ${n.impact}`} aria-hidden="true" />
                <div className="news-body">
                  <span className="t">{n.title}</span>
                  <div>
                    {n.rumor && <span className="tag rumor">Rumor</span>}
                    <span className={`tag ${n.impact}`}>{IMPACT[n.impact]}</span>
                  </div>
                  {n.summary && <p>{n.summary}</p>}
                  {n.scope === 'mercat' && (n.why || n.risk) && (
                    <span className="detail">
                      {[n.size, n.sector].filter(Boolean).join(' · ')}{(n.size || n.sector) && <br />}
                      {n.why && <><b>Per què pot interessar:</b> {n.why}<br /></>}
                      {n.risk && <><b>Risc:</b> {n.risk}</>}
                    </span>
                  )}
                  <span className="news-meta">
                    <span>{n.company} · {n.ticker}{n.time ? ` · ${n.time}` : ''}</span>
                    {safeHref(n.url) ? <a className="tap" href={safeHref(n.url)} target="_blank" rel="noreferrer">Font: {n.source}</a> : <span>Font: {n.source}</span>}
                  </span>
                  {n.scope === 'mercat' && !owned.has(n.ticker) && (
                    followed.has(n.ticker)
                      ? <span className="detail">La segueixes</span>
                      : <button className="btn small" disabled={busy === n.id} onClick={() => onFollow(n)}>Seguir {n.company}</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ))}
      </section>

      <section className="section" aria-labelledby="h-cal">
        <div className="section-head"><h2 id="h-cal">Calendari</h2></div>
        {events.length === 0 && <p className="muted">No hi ha dates guardades.</p>}
        {events.map((e) => {
          const [day, month] = dayMonth(e.date).split(' ');
          return (
            <div key={e.date + e.label} className="row">
              <span className="plan-date"><b>{day}</b><span>{month}</span></span>
              <div className="row-main">
                <span className="name" style={{ fontSize: 15 }}>{e.label}</span>
                <span className="sub">{[weekdayDay(e.date), e.time, e.ticker].filter(Boolean).join(' · ')}</span>
              </div>
            </div>
          );
        })}
      </section>

      {toStudy.length > 0 && (
        <section className="section" aria-labelledby="h-study">
          <div className="section-head"><h2 id="h-study">Empreses per estudiar</h2><a className="muted tap" style={{ fontSize: 14 }} href="#/seguiment">A Seguiment</a></div>
          {toStudy.map((o) => (
            <div key={o.id} className="row">
              <span className="avatar" aria-hidden="true" style={{ letterSpacing: '-0.02em' }}>{o.ticker.slice(0, 4)}</span>
              <div className="row-main"><span className="name">{o.company}</span><span className="sub">{o.why}</span></div>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
