import { useState } from 'react';
import { daysBetween, dividendNet, expectedDividends, holdings, isDividend, unrecordedDividends, yearlyPerShare, sharesBefore, type ExpectedDividend } from '@inversions/shared';
import type { Data } from '../data';
import { holdingColors, TickerAvatar } from '../brand';
import { getPayoutsKey } from '../payouts';
import { Card, Tile } from '../ui';
import { dayMonth, dmy, eur, MONTH_NAMES, num, pct, shares } from '../format';

export const usd = (n: number, currency: string) => n.toLocaleString('ca-ES', { style: 'currency', currency, maximumFractionDigits: 4 });
/** Link to the form with the figures of an announced dividend already in. */
export const recordHref = (d: ExpectedDividend) => `#/nou/dividend/${encodeURIComponent(d.ticker)}/${d.pay}/${d.gross.toFixed(2)}`;

const addMonths = (k: string, n: number) => { const m = +k.slice(0, 4) * 12 + +k.slice(5) - 1 + n; return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`; };
const monthName = (k: string) => `${MONTH_NAMES[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;
interface Part { ticker: string; amount: number; estimate: boolean }

const checked = (data: Data) => data.owned.some((p) => data.dividends.some((d) => d.ticker === p.ticker));

export function Dividends({ data, today }: { data: Data; today: string }) {
  const [view, setView] = useState<'next' | 'past'>('next');
  const name = (t: string) => [...data.purchases, ...data.watch].find((x) => x.ticker === t)?.company ?? t;
  const color = holdingColors(holdings(data.accounts, data.owned, data.prices));
  const expected = expectedDividends(data.dividends, data.purchases, data.movements, today);
  const missing = unrecordedDividends(data.dividends, data.purchases, data.movements, today);
  const received = data.movements.filter(isDividend);
  const month = today.slice(0, 7), yearAgo = addMonths(month, -11);
  const sum = (l: ExpectedDividend[]) => l.reduce((s, d) => s + d.gross, 0);
  const announced = expected.filter((d) => !d.estimate), guesses = expected.filter((d) => d.estimate);
  // Nothing downloaded is not the same as no dividends.
  const nothing = checked(data) ? 'Cap' : 'Sense dades';
  const lastYear = received.filter((d) => d.date.slice(0, 7) >= yearAgo);

  const months = view === 'next'
    ? Array.from({ length: 13 }, (_, i) => addMonths(month, i)).map((k) => ({ k, parts: expected.filter((d) => d.pay.startsWith(k)).map((d): Part => ({ ticker: d.ticker, amount: d.gross, estimate: d.estimate })) }))
    : Array.from({ length: 12 }, (_, i) => addMonths(yearAgo, i)).map((k) => ({ k, parts: received.filter((d) => d.date.startsWith(k)).map((d): Part => ({ ticker: d.ticker, amount: dividendNet(d), estimate: false })) }));

  const owned = [...new Set(data.owned.map((p) => p.ticker))];
  const rows = owned.map((t) => {
    const p = data.dividends.find((d) => d.ticker === t), lots = data.owned.filter((x) => x.ticker === t);
    const invested = lots.reduce((s, x) => s + x.shares * x.price + x.fee, 0), n = lots.reduce((s, x) => s + x.shares, 0);
    const perShare = p ? yearlyPerShare(p, today) : 0, price = data.prices.find((x) => x.ticker === t)?.priceEur;
    return { t, p, year: perShare * n, onCost: invested > 0 ? (perShare * n / invested) * 100 : 0, onPrice: price ? (perShare / price) * 100 : null };
  }).sort((a, b) => b.year - a.year);
  const payers = rows.filter((r) => r.year > 0), none = rows.filter((r) => r.p && r.year === 0), unknown = rows.filter((r) => !r.p);
  const old = data.dividends.filter((d) => owned.includes(d.ticker) && daysBetween(d.fetched, today) > 30).length;
  const groups = [...new Set(expected.map((d) => d.pay.slice(0, 7)))];

  return (
    <>
      <dl className="tiles four">
        <Tile label="Cobrat en un any, net" value={lastYear.length ? eur(lastYear.reduce((s, d) => s + dividendNet(d), 0)) : 'Cap'} />
        <Tile label="Anunciat, brut" value={announced.length ? eur(sum(announced)) : nothing} />
        <Tile label="Estimat, brut" value={guesses.length ? eur(sum(guesses)) : nothing} />
        <Tile label="Proper cobrament" value={expected[0] ? `${expected[0].estimate ? 'Cap al ' : ''}${dayMonth(expected[0].pay)}` : nothing} />
      </dl>
      {!data.dividends.length && (
        <Card title="Falten els dividends de les empreses">
          <p className="detail">{getPayoutsKey() ? "La clau ja hi és, però encara no s'ha descarregat res." : "Amb una clau gratuïta d'Alpha Vantage, l'app sap quins dividends han anunciat les teves empreses i quan els paguen."} Mentrestant, aquí només hi surten els que registres tu.</p>
          <a className="btn small" href="#/ajustos">Obre els ajustos</a>
        </Card>
      )}
      {missing.length > 0 && (
        <Card title="Per registrar" note="Ja s'haurien d'haver pagat i no els tens a l'historial. L'import és brut i aproximat: posa-hi el que t'hagi arribat al broker.">
          {missing.map((d) => <a key={d.ticker + d.ex} className="row" href={recordHref(d)}><TickerAvatar ticker={d.ticker} /><span className="row-main"><span className="name">{name(d.ticker)}</span><span className="sub">{d.payKnown ? `Pagat el ${dmy(d.pay)}` : 'Dia de pagament no publicat'}</span></span><span className="row-end"><span className="name">≈ {eur(d.gross)}</span><span className="sub accent-text">Registrar</span></span></a>)}
        </Card>
      )}
      <div className="split">
        <div className="stack">
          <Card title="Per mes" note={view === 'next' ? !expected.length ? undefined : "L'estimació repeteix els pagaments dels últims 12 mesos amb les accions que tens ara. No és cap promesa: cada empresa pot apujar, retallar o suspendre el dividend. Imports bruts, al canvi de l'última descàrrega." : 'Dividends que has registrat, un cop tretes les retencions.'}>
            <div className="periods" role="group" aria-label="Període">
              <button aria-pressed={view === 'next'} onClick={() => setView('next')}>Propers 12 mesos</button>
              <button aria-pressed={view === 'past'} onClick={() => setView('past')}>Cobrats</button>
            </div>
            <MonthBars key={view} months={months} color={color} name={name} total={view === 'next' ? 'Previst, brut' : 'Cobrat, net'} empty={view === 'next' ? !checked(data) ? "Encara no se sap: falta descarregar els dividends de les empreses que tens." : 'No hi ha cap dividend anunciat ni estimat per a les accions que tens.' : 'No has registrat cap dividend en els últims 12 mesos.'} />
          </Card>
          {rows.length > 0 && data.dividends.length > 0 && (
            <Card title="Per empresa" note={`Any calculat amb els pagaments dels últims 12 mesos i les accions d'ara, abans d'impostos. Font: ${[...new Set(data.dividends.map((d) => d.source))].join(', ')}.${old ? ` ${old === 1 ? 'Una empresa té' : `${old} empreses tenen`} dades de fa més de 30 dies.` : ''}`}>
              {payers.map((r) => <a key={r.t} className="row" href={`#/empresa/${encodeURIComponent(r.t)}`}><TickerAvatar ticker={r.t} /><span className="row-main"><span className="name">{name(r.t)}</span><span className="sub">{pct(r.onCost, false)} del cost{r.onPrice !== null && `, ${pct(r.onPrice, false)} del preu`}</span></span><span className="row-end"><span className="name">{eur(r.year)}</span><span className="sub">a l'any</span></span></a>)}
              {none.length > 0 && <p className="detail">Sense dividends en els últims 12 mesos: {none.map((r) => name(r.t)).join(', ')}.</p>}
              {unknown.length > 0 && <p className="detail">Encara sense consultar: {unknown.map((r) => name(r.t)).join(', ')}.</p>}
            </Card>
          )}
        </div>
        <Card title="Calendari">
          {groups.length === 0 && <p className="muted">{checked(data) ? 'No hi ha cap dividend anunciat ni estimat.' : 'Encara no hi ha dades de les empreses que tens.'}</p>}
          {groups.map((k) => (
            <div key={k} className="month">
              <div className="month-head"><h3>{monthName(k)}</h3><b className="accent-text">{eur(sum(expected.filter((d) => d.pay.startsWith(k))))}</b></div>
              {expected.filter((d) => d.pay.startsWith(k)).map((d) => <ExpectedRow key={d.ticker + d.ex} d={d} name={name(d.ticker)} today={today} />)}
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}

function ExpectedRow({ d, name, today }: { d: ExpectedDividend; name: string; today: string }) {
  return (
    <a className="row" href={`#/empresa/${encodeURIComponent(d.ticker)}`}>
      <TickerAvatar ticker={d.ticker} />
      <span className="row-main">
        <span className="name">{name}</span>
        <span className="sub">{shares(d.shares)} × {usd(d.perShare, d.currency)}</span>
        {!d.estimate && d.ex > today && <span className="sub">Cal tenir-les abans del {dayMonth(d.ex)}</span>}
      </span>
      <span className="row-end">
        <span className="name">{d.estimate ? '≈ ' : ''}{eur(d.gross)}</span>
        <span className="sub">{d.estimate ? `Estimat, cap al ${dayMonth(d.pay)}` : d.payKnown ? `Anunciat, ${dayMonth(d.pay)}` : 'Anunciat, sense dia'}</span>
      </span>
    </a>
  );
}

const HEIGHT = 150;
/** One bar per month, split by company. Dashed blocks are estimates. Tap a month to see its parts. */
function MonthBars({ months, color, name, total, empty }: { months: { k: string; parts: Part[] }[]; color: (t: string) => string; name: (t: string) => string; total: string; empty: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const sumOf = (p: Part[]) => p.reduce((s, x) => s + x.amount, 0);
  const max = Math.max(...months.map((m) => sumOf(m.parts)));
  if (!(max > 0)) return <p className="muted">{empty}</p>;
  const parts = picked ? months.find((m) => m.k === picked)!.parts : months.flatMap((m) => m.parts);
  const tickers = [...new Set(months.flatMap((m) => m.parts.map((p) => p.ticker)))];
  return (
    <>
      <p className="perf-head" aria-live="polite"><span className="muted small">{picked ? monthName(picked) : total}</span><b>{eur(sumOf(parts))}</b></p>
      <div className="flux" role="group" aria-label="Dividends per mes">
        {months.map((m) => (
          <button key={m.k} type="button" aria-pressed={m.k === picked} aria-label={`${monthName(m.k)}: ${eur(sumOf(m.parts))}${m.parts.some((p) => p.estimate) ? ', amb estimacions' : ''}`} onClick={() => setPicked(m.k === picked ? null : m.k)}>
            <span className="flux-up div-up" style={{ height: HEIGHT + 8 }}>{m.parts.map((p, i) => <i key={i} className={p.estimate ? 'pending' : ''} style={{ height: Math.max(4, (p.amount / max) * HEIGHT), ['--c' as string]: color(p.ticker) }} />)}</span>
            <span aria-hidden="true">{MONTH_NAMES[Number(m.k.slice(5)) - 1]![0]}</span>
          </button>
        ))}
      </div>
      <dl className="legend flux-legend">{tickers.map((t) => <div key={t}><dt><i style={{ background: color(t) }} />{name(t)}</dt><dd>{eur(sumOf(parts.filter((p) => p.ticker === t)))}</dd></div>)}</dl>
      {months.some((m) => m.parts.some((p) => p.estimate)) && <p className="detail">Ple: anunciat per l'empresa. Ratllat: estimació.</p>}
    </>
  );
}

/** Card for the page of one company, held or only followed. */
export function CompanyDividends({ data, ticker, today }: { data: Data; ticker: string; today: string }) {
  const p = data.dividends.find((d) => d.ticker === ticker);
  if (!p) return null;
  const year = yearlyPerShare(p, today), price = data.prices.find((x) => x.ticker === ticker)?.priceEur;
  const next = expectedDividends([p], data.purchases, data.movements, today)[0];
  const last = [...p.items].reverse().slice(0, 5);
  const note = `Per acció i abans d'impostos. Font: ${p.source}, ${dmy(p.fetched)}.${daysBetween(p.fetched, today) > 30 ? ' Té més de 30 dies.' : ''}`;
  if (!last.length) return <Card title="Dividends" note={`Font: ${p.source}, ${dmy(p.fetched)}.`}><p className="muted">No hi consta cap dividend en els últims tres anys.</p></Card>;
  return (
    <Card title="Dividends" note={note}>
      <div className="summary-line"><span>Últims 12 mesos</span><b>{year > 0 ? `≈ ${eur(year)}${price ? `, ${num((year / price) * 100)} % del preu` : ''}` : 'Cap'}</b></div>
      {next && <div className="summary-line"><span>{next.estimate ? 'Proper, estimat' : 'Proper, anunciat'}</span><b>{next.estimate ? '≈ ' : ''}{eur(next.gross)}, {dayMonth(next.pay)}</b></div>}
      {last.map((i) => {
        const had = sharesBefore(data.purchases, data.movements, ticker, i.ex);
        return <div key={i.ex} className="row"><span className="row-main"><span className="name">{i.pay ? dmy(i.pay) : 'Dia de pagament no publicat'}</span><span className="sub">{i.ex > today ? `Cal tenir-la abans del ${dmy(i.ex)}` : `Abans del ${dmy(i.ex)}${had ? `, en tenies ${shares(had)}` : ''}`}</span></span><span className="row-end"><span className="name">{usd(i.amount, p.currency)}</span>{(i.pay ?? i.ex) > today && <span className="sub accent-text">Anunciat</span>}</span></div>;
      })}
    </Card>
  );
}
