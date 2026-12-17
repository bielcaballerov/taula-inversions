import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { daysBetween, type NewsItem } from '@inversions/shared';
import type { Data } from '../data';
import { TickerAvatar } from '../brand';
import { Card, Tabs, TopBar } from '../ui';
import { dayMonth, dmy } from '../format';

const TABS: [string, string][] = [['#/noticies', 'La meva cartera'], ['#/noticies/seguiment', 'En seguiment'], ['#/noticies/mercat', 'Mercat'], ['#/noticies/resum', 'Resum']];

/** Only http(s) links reach an href (the schema already enforces it; this guards cached or older data). */
export const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? u : undefined);

export function NewsArticle({ n, today, children }: { n: NewsItem; today: string; children?: React.ReactNode }) {
  const ago = daysBetween(n.date, today);
  const href = safeHref(n.url);
  return (
    <article className="news">
      <TickerAvatar ticker={n.ticker} size={36} />
      <div className="news-body">
        <span className="muted small">{n.company}, {ago === 0 ? 'avui' : ago === 1 ? 'ahir' : dayMonth(n.date)}{n.time ? `, ${n.time}` : ''}</span>
        <h3>{n.title}</h3>
        {n.summary && <p>{n.summary}</p>}
        {n.scope === 'mercat' && (n.why || n.risk) && (
          <span className="detail">
            {[n.size, n.sector].filter(Boolean).join(', ')}{(n.size || n.sector) && <br />}
            {n.why && <><b>Per què pot interessar:</b> {n.why}<br /></>}
            {n.risk && <><b>Risc:</b> {n.risk}</>}
          </span>
        )}
        <div className="news-foot">
          <span>{n.rumor && <span className="tag rumor">Rumor</span>}<span className={`tag ${n.impact}`}>Impacte {n.impact}</span></span>
          {href ? <a className="tap" href={href} target="_blank" rel="noreferrer">{n.source}<ExternalLink size={13} aria-hidden="true" /></a> : <span>{n.source}</span>}
        </div>
        {children}
      </div>
    </article>
  );
}

export function Noticies({ data, today, tab, follow }: { data: Data; today: string; tab: string; follow: (w: { ticker: string; company: string; size?: string; sector?: string; why?: string }) => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const followed = new Set(data.watch.map((w) => w.ticker));
  const owned = new Set(data.owned.map((p) => p.ticker));
  const scope = tab === 'seguiment' || tab === 'mercat' ? tab : 'cartera';
  const items = data.news.filter((n) => n.scope === scope).sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));
  const onFollow = async (n: NewsItem) => {
    setBusy(n.id);
    try { await follow({ ticker: n.ticker, company: n.company, size: n.size, sector: n.sector, why: n.why }); } finally { setBusy(null); }
  };

  if (tab === 'resum') return <><TopBar title="Notícies" /><Tabs label="Notícies" items={TABS} current="#/noticies/resum" /><Resums data={data} /></>;

  return (
    <>
      <TopBar title="Notícies" />
      <Tabs label="Notícies" items={TABS} current={scope === 'cartera' ? '#/noticies' : `#/noticies/${scope}`} />
      <Card>
        <h2 className="sr-only">{TABS.find(([href]) => href.endsWith(scope))?.[1] ?? TABS[0]![1]}</h2>
        {items.length === 0 && <p className="muted">Encara no hi ha notícies aquí. Escriu /noticies-borsa a Claude.</p>}
        {items.map((n) => (
          <NewsArticle key={n.id} n={n} today={today}>
            {n.scope === 'mercat' && !owned.has(n.ticker) && (followed.has(n.ticker)
              ? <span className="detail">La segueixes</span>
              : <button className="btn small" disabled={busy === n.id} onClick={() => onFollow(n)}>Seguir {n.company}</button>)}
          </NewsArticle>
        ))}
      </Card>
      {items.some((n) => n.ticker === 'ANT') && <p className="chart-note">Claude és un model d'Anthropic: conflicte d'interessos.</p>}
      <p className="chart-note">
        Ningú pot saber per endavant què pujarà. El que no està confirmat per una font fiable porta l'etiqueta <b>Rumor</b>.
        Davant d'una notícia molt viral, val la pena esperar 24 hores abans de decidir res. Desconfia de promeses de multiplicar diners, grups de WhatsApp o Telegram i presses.
      </p>
    </>
  );
}

/** Weekly summaries written by Claude, newest open. Always plain text. */
function Resums({ data }: { data: Data }) {
  const list = [...data.summaries].sort((a, b) => b.date.localeCompare(a.date));
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  return (
    <>
      {list.length === 0 && <Card title="Encara no hi ha cap resum"><p className="detail">Demana a Claude: «Fes-me el resum de la setmana». Hi sortirà com ha anat la teva cartera, què ha passat i quines dates venen.</p></Card>}
      {list.map((s, i) => (
        <Card key={s.id} title={s.title} note={`Escrit per Claude el ${dmy(s.date)}. No és cap recomanació.`}>
          <details className="summary" open={i === 0}>
            <summary>{i === 0 ? 'Amaga o mostra' : 'Llegir-lo'}</summary>
            <p className="prose">{s.body}</p>
            {s.sources.length > 0 && <p className="detail">Fonts: {s.sources.map((u, j) => <span key={u}>{j > 0 && ', '}{safeHref(u) ? <a href={u} target="_blank" rel="noopener noreferrer">{host(u)}</a> : u}</span>)}.</p>}
          </details>
        </Card>
      ))}
      {list.some((s) => /anthropic/i.test(s.title + s.body)) && <p className="chart-note">Claude és un model d'Anthropic: conflicte d'interessos.</p>}
      <p className="chart-note">Ningú pot saber per endavant què pujarà.</p>
    </>
  );
}
