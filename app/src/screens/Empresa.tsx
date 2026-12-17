import { useState } from 'react';
import { daysBetween, movingAverage, dividendNet, isDividend, matchSales, purchaseCost, saleProceeds, periodSlice, positions, tickerSeries, type SeriesPoint } from '@inversions/shared';
import type { Data } from '../data';
import { Chart } from '../Chart';
import { TickerAvatar } from '../brand';
import { Badge, Card, PERIODS, Periods, Tile, TopBar, type Period } from '../ui';
import { dayIn, dayMonth, dmy, eur, eur0, pct, shares, signedEur, tone } from '../format';
import { NewsArticle } from './Noticies';
import { NoteDialog, type Remove } from '../NoteDialog';
import type { Put } from './Moviments';
import { Scores } from './Analisis';
import { CompanyDividends } from './Dividends';

// Averages are drawn in colours far from the green and red of the price line.
const AVERAGES: [number, string][] = [[50, 'var(--p2)'], [100, 'var(--p4)'], [200, 'var(--p7)']];

/** Everything the app knows about one company, owned or not. */
export function Empresa({ data, ticker, today, put, remove }: { put: Put; remove: Remove; data: Data; ticker: string; today: string }) {
  const [period, setPeriod] = useState<Period>('Màx');
  const [noting, setNoting] = useState(false);
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const pos = positions(data.owned, data.prices).find((p) => p.ticker === ticker);
  const price = data.prices.find((p) => p.ticker === ticker);
  const news = data.news.filter((n) => n.ticker === ticker).sort((a, b) => b.date.localeCompare(a.date));
  const analysis = data.analyses.find((a) => a.ticker === ticker);
  const watched = data.watch.find((w) => w.ticker === ticker);
  const named = [pos, analysis, watched, news[0], price, ...data.purchases.filter((p) => p.ticker === ticker), ...data.plan.filter((p) => p.ticker === ticker)].find((x) => x && x.company !== ticker);
  const name = named?.company ?? ticker;
  const mine = data.notes.find((n) => n.id === ticker);
  const buys = data.purchases.filter((p) => p.ticker === ticker).sort((a, b) => b.date.localeCompare(a.date));
  const realized = matchSales(data.purchases, data.movements).realized.filter((r) => r.sale.ticker === ticker);
  const dividends = data.movements.filter(isDividend).filter((d) => d.ticker === ticker);
  const realizedGain = realized.reduce((s, r) => s + r.gain, 0);
  const trades = [
    ...buys.map((b) => ({ id: b.id, date: b.date, label: `Compra, ${shares(b.shares)} × ${eur(b.price)}`, amount: -purchaseCost(b), sub: `comissió ${eur(b.fee)}`, tone: '' })),
    ...realized.map((r) => ({ id: r.sale.id, date: r.sale.date, label: `Venda, ${shares(r.sale.shares)} × ${eur(r.sale.price)}`, amount: saleProceeds(r.sale), sub: `${r.gain >= 0 ? 'guany' : 'pèrdua'} ${signedEur(r.gain)}`, tone: tone(r.gain) })),
    ...dividends.map((d) => ({ id: d.id, date: d.date, label: 'Dividend net', amount: dividendNet(d), sub: `brut ${eur(d.gross)}`, tone: '' })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const pending = data.plan.filter((t) => t.ticker === ticker && t.status === 'Pendent');
  const full = tickerSeries(ticker, data.daily, data.prices);
  const series = periodSlice(full, today, PERIODS[period]);
  const [averages, setAverages] = useState<number[]>([]);
  const lines = AVERAGES.filter(([n]) => averages.includes(n)).map(([n, color]) => ({ points: movingAverage(full, n).filter((p) => series.length && p.d >= series[0]!.d), color, name: `Mitjana de ${n} dies` }));
  const shown = scrub ?? series.at(-1);
  const move = series.length > 1 ? (shown!.v / series[0]!.v - 1) * 100 : null;

  return (
    <>
      <TopBar back={pos || buys.length ? { to: '#/cartera', label: 'Cartera' } : { to: '#/seguiment', label: 'En seguiment' }} />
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
          {(realized.length > 0 || dividends.length > 0) && (
            <dl className="tiles">
              {realized.length > 0 && <Tile label="Guany realitzat" value={signedEur(realizedGain)} tone={tone(realizedGain)} />}
              {dividends.length > 0 && <Tile label="Dividends nets" value={eur(dividends.reduce((s, d) => s + dividendNet(d), 0))} />}
            </dl>
          )}
          {watched?.why && <Card title="Per què la segueixes"><p className="detail">{watched.why}</p></Card>}
          <Card title="Preu" note={price ? `Preu del ${dmy(price.asOf)}. Font: ${price.source}.${daysBetween(price.asOf, today) > 30 ? ' Té més de 30 dies.' : ''}` : undefined}>
            <Periods value={period} onChange={(p) => { setPeriod(p); setScrub(null); }} />
            {shown && <div className="perf-head"><span className="muted small">{move === null ? dayMonth(shown.d) : `Del ${dayIn(series[0]!.d, series[0]!.d, series.at(-1)!.d)} al ${dayIn(shown.d, series[0]!.d, series.at(-1)!.d)}`}</span><span className="head-total"><b>{eur(shown.v)}</b>{move !== null && <Badge v={move} />}</span></div>}
            {full.length > 1 ? <Chart points={series} tone={tone(series.at(-1)!.v - series[0]!.v) as 'gain' | 'loss' | ''} area height={180} onScrub={setScrub} label={`Preu ${name}`} format={eur} lines={lines} /> : <p className="muted">Encara no hi ha prou preus guardats per fer el gràfic.</p>}
            {full.length > 1 && (
              <div className="averages" role="group" aria-label="Mitjanes del preu">
                <span className="muted small">Mitjana de dies</span>
                {AVERAGES.map(([n, color]) => <button key={n} type="button" className="chip" disabled={full.length < n} aria-pressed={averages.includes(n)} onClick={() => setAverages(averages.includes(n) ? averages.filter((x) => x !== n) : [...averages, n])}><i style={{ background: color }} aria-hidden="true" />{n}</button>)}
              </div>
            )}
            {full.length > 1 && full.length < 200 && <p className="chart-note">Hi ha {full.length} dies de preus. Cada mitjana surt quan n'hi ha prou.</p>}
          </Card>
          {trades.length > 0 && (
            <Card title="Moviments" aside={<a className="accent" href={`#/nou/compra/${encodeURIComponent(ticker)}`}>Registrar</a>}>
              {trades.map((t) => <div key={t.id} className="row"><span className="row-main"><span className="name">{dmy(t.date)}</span><span className="sub">{t.label}</span></span><span className="row-end"><span className="name">{signedEur(t.amount)}</span><span className={`sub ${t.tone}`}>{t.sub}</span></span></div>)}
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
          <Card title="Etiquetes i nota" aside={<button className="accent" onClick={() => setNoting(true)}>{mine ? 'Edita' : 'Afegeix'}</button>}>
            {!mine && <p className="muted">Apunta per què la tens o què vols vigilar.</p>}
            {!!mine?.tags.length && <span className="tags">{mine.tags.map((t) => <span key={t} className="tag">{t}</span>)}</span>}
            {mine?.note && <p className="prose">{mine.note}</p>}
          </Card>
          <CompanyDividends data={data} ticker={ticker} today={today} />
          {news.length > 0 && <Card title="Notícies" note={ticker === 'ANT' ? "Claude és un model d'Anthropic: conflicte d'interessos." : undefined}>{news.map((n) => <NewsArticle key={n.id} n={n} today={today} />)}</Card>}
        </div>
      </div>
      {noting && <NoteDialog id={ticker} name={name} data={data} put={put} remove={remove} onClose={() => setNoting(false)} />}
    </>
  );
}
