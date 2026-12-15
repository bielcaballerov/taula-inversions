import { useState } from 'react';
import { daysBetween, periodSlice, positions, tickerSeries, type SeriesPoint } from '@inversions/shared';
import type { Data } from '../data';
import { Chart } from '../Chart';
import { TickerAvatar } from '../brand';
import { Badge, Card, PERIODS, Periods, Tile, TopBar, type Period } from '../ui';
import { dayMonth, dmy, eur, eur0, pct, shares, signedEur, tone } from '../format';
import { NewsArticle } from './Noticies';
import { Scores } from './Analisis';

/** Everything the app knows about one company, owned or not. */
export function Empresa({ data, ticker, today }: { data: Data; ticker: string; today: string }) {
  const [period, setPeriod] = useState<Period>('Màx');
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const pos = positions(data.purchases, data.prices).find((p) => p.ticker === ticker);
  const price = data.prices.find((p) => p.ticker === ticker);
  const news = data.news.filter((n) => n.ticker === ticker).sort((a, b) => b.date.localeCompare(a.date));
  const analysis = data.analyses.find((a) => a.ticker === ticker);
  const watched = data.watch.find((w) => w.ticker === ticker);
  const named = [pos, analysis, watched, news[0], price, ...data.plan.filter((p) => p.ticker === ticker)].find((x) => x && x.company !== ticker);
  const name = named?.company ?? ticker;
  const buys = data.purchases.filter((p) => p.ticker === ticker).sort((a, b) => b.date.localeCompare(a.date));
  const pending = data.plan.filter((t) => t.ticker === ticker && t.status === 'Pendent');
  const full = tickerSeries(ticker, data.history, data.prices);
  const series = periodSlice(full, today, PERIODS[period]);
  const shown = scrub ?? series.at(-1);
  const move = series.length > 1 ? (shown!.v / series[0]!.v - 1) * 100 : null;

  return (
    <>
      <TopBar back={pos ? { to: '#/cartera', label: 'Cartera' } : { to: '#/seguiment', label: 'En seguiment' }} />
      <div className="company-head">
        <TickerAvatar ticker={ticker} size={56} />
        <div>
          <h1>{name}{name !== ticker && <span className="muted"> {ticker}</span>}</h1>
          <strong>{pos?.value != null ? eur(pos.value) : price ? eur(price.priceEur) : 'Sense preu'}</strong>
          {pos?.pl != null && <span className="arc-change"><span className={tone(pos.pl)}>{signedEur(pos.pl)}</span><Badge v={pos.plPct!} /></span>}
        </div>
      </div>
      <div className="split">
        <div className="stack">
          {pos && (
            <dl className="tiles">
              <Tile label="Accions" value={shares(pos.shares)} />
              <Tile label="Cost mitjà" value={eur(pos.invested / pos.shares)} />
              <Tile label="Preu ara" value={price ? eur(price.priceEur) : 'Sense preu'} />
              <Tile label="Pes a les accions" value={pos.weight === null ? 'Sense preu' : pct(pos.weight, false)} />
            </dl>
          )}
          {watched?.why && <Card title="Per què la segueixes"><p className="detail">{watched.why}</p></Card>}
          <Card title="Preu" note={price ? `Preu del ${dmy(price.asOf)}. Font: ${price.source}.${daysBetween(price.asOf, today) > 30 ? ' Té més de 30 dies.' : ''}` : undefined}>
            <Periods value={period} onChange={(p) => { setPeriod(p); setScrub(null); }} />
            {shown && <div className="perf-head"><span className="muted small">{move === null ? dayMonth(shown.d) : `Del ${dayMonth(series[0]!.d)} al ${dayMonth(shown.d)}`}</span><span className="head-total"><b>{eur(shown.v)}</b>{move !== null && <Badge v={move} />}</span></div>}
            {full.length > 1 ? <Chart points={series} tone={tone(series.at(-1)!.v - series[0]!.v) as 'gain' | 'loss' | ''} area height={180} onScrub={setScrub} label={`Preu ${name}`} format={eur} /> : <p className="muted">Encara no hi ha prou preus guardats per fer el gràfic.</p>}
          </Card>
          {buys.length > 0 && (
            <Card title="Compres">
              {buys.map((b) => <div key={b.id} className="row"><span className="row-main"><span className="name">{dmy(b.date)}</span><span className="sub">{shares(b.shares)} × {eur(b.price)}</span></span><span className="row-end"><span className="name">{eur(b.shares * b.price + b.fee)}</span><span className="sub">comissió {eur(b.fee)}</span></span></div>)}
            </Card>
          )}
          {pending.length > 0 && (
            <Card title="Trams pendents" aside={<a className="accent" href="#/pla">Pla</a>}>
              {pending.map((t) => <div key={t.id} className="row"><span className="row-main"><span className="name">Tram {t.tranche}</span><span className="sub">{t.condition}</span></span><span className="row-end"><span className="name">{eur0(t.amount)}</span><span className="sub">{t.fromDate ? dayMonth(t.fromDate) : 'Sense data'}</span></span></div>)}
            </Card>
          )}
        </div>
        <div className="stack">
          {analysis && <Card title={`Anàlisi del ${dayMonth(analysis.date)}`} aside={<a className="accent" href={`#/analisis/${encodeURIComponent(ticker)}`}>Llegir-la</a>} note="Fet amb Claude. No és una recomanació."><Scores scores={analysis.scores} /></Card>}
          {news.length > 0 && <Card title="Notícies" note={ticker === 'ANT' ? "Claude és un model d'Anthropic: conflicte d'interessos." : undefined}>{news.map((n) => <NewsArticle key={n.id} n={n} today={today} />)}</Card>}
        </div>
      </div>
    </>
  );
}
