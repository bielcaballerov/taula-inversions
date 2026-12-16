import { useMemo, useState } from 'react';
import { INDEXES, indexSeries, irr, maxDrawdown, monthlyReturns, performanceDays, performanceSlice, sameMoney, type SeriesPoint } from '@inversions/shared';
import type { Data } from '../data';
import { Chart } from '../Chart';
import { Badge, Card, PERIODS, Periods, Select, Tile, type Period } from '../ui';
import { dayIn, dmy, eur, MONTH_NAMES, num, pct, signedEur, tone } from '../format';

const INDEX_COLOR = 'var(--p2)';

/** How the shares have done, measured so it can be compared with an index. Funds have no history, so they stay out. */
export function Rendiment({ data, today }: { data: Data; today: string }) {
  const [period, setPeriod] = useState<Period>('Màx');
  const [indexId, setIndexId] = useState<string>(INDEXES[0].id);
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const all = useMemo(() => performanceDays(data.purchases, data.movements, data.prices, data.daily, today), [data.purchases, data.movements, data.prices, data.daily, today]);
  if (all.length < 2) return <p className="muted">Quan tinguis una compra i almenys dos dies amb preu, aquí veuràs com van les teves accions.</p>;

  const days = performanceSlice(all, today, PERIODS[period]);
  const index = INDEXES.find((i) => i.id === indexId)!, closes = data.closes.find((c) => c.ticker === indexId);
  const mine = days.map((x) => ({ d: x.d, v: x.ttwror })), other = indexSeries(days, closes);
  const at = scrub ? mine.findIndex((p) => p.d === scrub.d) : mine.length - 1;
  const total = mine.at(-1)!.v, rate = irr(days), same = sameMoney(days, closes), fall = maxDrawdown(days);
  // What was earned in the period, in euros: value and money out, minus money in.
  const gain = days.at(-1)!.value + days.reduce((s, x) => s + x.out - x.in, 0);
  const months = monthlyReturns(all.map((x) => ({ d: x.d, v: x.ttwror })));
  const years = [...new Set(months.map((m) => m.month.slice(0, 4)))].reverse();
  const strongest = Math.max(...months.map((m) => Math.abs(m.pct)), 1);
  const noToday = period === 'Avui' && !data.owned.some((x) => data.prices.some((q) => q.ticker === x.ticker && q.asOf === today));

  return (
    <>
      <Periods value={period} onChange={(p) => { setPeriod(p); setScrub(null); }} />
      {noToday && <p className="chart-note">Encara no hi ha preus d'avui.</p>}
      <dl className="tiles four">
        <Tile label="Rendibilitat" value={noToday ? 'Sense dades' : pct(total)} tone={noToday ? '' : tone(Math.round(total * 100))} />
        <Tile label={index.name} value={other.length ? pct(other.at(-1)!.v) : 'Sense dades'} tone={other.length ? tone(Math.round(other.at(-1)!.v * 100)) : ''} />
        <Tile label={rate?.annual != null ? 'TIR anual' : 'TIR del període'} value={rate && !noToday ? pct(rate.annual ?? rate.period) : 'Sense dades'} tone={rate && !noToday ? tone(Math.round(rate.period * 100)) : ''} />
        <Tile label="Caiguda màxima" value={fall ? pct(fall.pct) : 'Cap'} tone={fall ? 'loss' : ''} />
      </dl>
      <div className="columns">
        <div className="stack">
          <Card title="Accions i índex" aside={<Select small label="Índex" value={indexId} onChange={setIndexId} options={INDEXES.map((i): [string, string] => [i.id, i.name])} />}
            note={closes && other.length ? `En euros. L'índex se segueix amb el fons ${index.fund}, amb dividends reinvertits. Font: ${closes.source}, del ${dmy(closes.fetched)}.` : undefined}>
            <div className="versus" aria-live="polite">
              <span><i style={{ color: `var(--${tone(total) || 'text'})` }} aria-hidden="true" />Les teves accions <Badge v={mine[at]!.v} /></span>
              {other.length > 0 && <span><i className="dashed" style={{ color: INDEX_COLOR }} aria-hidden="true" />{index.name} <Badge v={other[at]!.v} /></span>}
              <span className="muted">{scrub ? dayIn(scrub.d, mine[0]!.d, today) : `Des del ${dayIn(mine[0]!.d, mine[0]!.d, today)}`}</span>
            </div>
            <Chart points={mine} tone={tone(total) as 'gain' | 'loss' | ''} baseline={0} height={230} onScrub={setScrub} format={(v) => pct(v)} lines={other.length ? [{ points: other, color: INDEX_COLOR, dashed: true }] : []}
              label={`Rendibilitat de les accions: ${pct(total)}${other.length ? `. ${index.name}: ${pct(other.at(-1)!.v)}` : ''}.`} />
            {!other.length && <p className="detail">{closes && closes.points.at(-1)![0] <= mine[0]!.d ? "L'índex només té preus de tancament: encara no hi ha el d'aquest període." : closes ? `L'historial de l'índex no arriba fins al ${dmy(mine[0]!.d)}.` : <>Per comparar-te amb un índex cal l'historial de preus. <a href="#/ajustos">Posa-hi una clau gratuïta a Ajustos</a>.</>}</p>}
          </Card>
          <Card title="Els mateixos diners a l'índex" note="Com si cada compra i cada venda s'haguessin fet el mateix dia amb el fons de l'índex, sense comissions. Mira el passat: no diu res del que passarà.">
            <div className="summary-line"><span>Les teves accions</span><b className={tone(gain)}>{signedEur(gain)}</b></div>
            <div className="summary-line"><span>{index.name}</span>{same ? <b className={tone(same.gain)}>{signedEur(same.gain)}</b> : <span className="muted">Sense dades</span>}</div>
            {same && <div className="summary-line"><span>Diferència</span><b className={tone(gain - same.gain)}>{signedEur(gain - same.gain)}</b></div>}
          </Card>
        </div>
        <div className="stack">
          <Card title="Caigudes des del màxim" note={fall ? `La més gran: ${pct(fall.pct)}, del ${dmy(fall.from)} al ${dmy(fall.to)}. ${fall.recovered ? `Recuperada el ${dmy(fall.recovered)}.` : 'Encara no recuperada.'}` : 'No ha baixat mai del punt més alt.'}>
            <Chart points={days.map((x) => ({ d: x.d, v: x.drawdown }))} tone="loss" baseline={0} area height={150} format={(v) => (v === 0 ? '' : pct(v))} label={fall ? `Caiguda màxima: ${pct(fall.pct)}.` : 'Cap caiguda.'} />
          </Card>
          <Card title="Mes a mes" note="Des de la primera compra. El primer mes i l'actual poden ser parcials.">
            {years.map((y) => (
              <div key={y}>
                <h3>{y}</h3>
                <div className="months">
                  {MONTH_NAMES.map((name, i) => {
                    const m = months.find((x) => x.month === `${y}-${String(i + 1).padStart(2, '0')}`);
                    return <div key={name} className={m ? 'filled' : ''} style={m ? { background: `color-mix(in srgb, var(--${m.pct < 0 ? 'loss' : 'gain'}) ${Math.round(8 + (Math.abs(m.pct) / strongest) * 22)}%, var(--card))` } : undefined}><span><span aria-hidden="true">{name.slice(0, 3)}</span><span className="sr-only">{name}</span></span><b>{m ? `${m.pct < 0 ? '−' : '+'}${num(Math.round(Math.abs(m.pct) * 10) / 10)}` : <span className="sr-only">Sense dades</span>}{!m && <span aria-hidden="true">–</span>}</b></div>;
                  })}
                </div>
              </div>
            ))}
          </Card>
          <Card title="Què vol dir cada xifra">
            <p className="detail"><b>Rendibilitat</b> (TTWROR): com han anat les empreses, sense que hi influeixi quan hi vas posar més o menys diners. És la que es pot comparar amb un índex.</p>
            <p className="detail"><b>TIR</b>: com han anat els teus diners, tenint en compte quan els vas posar. {rate?.annual == null && "Amb menys d'un any es dona la del període, perquè passar-la a anual enganyaria."}</p>
            <p className="detail">Inclouen comissions i dividends. Els fons i el bitcoin no hi són perquè no tenen historial. {data.purchases.some((p) => p.ticker === 'ANT') && "Entre les accions hi ha Anthropic. Claude és un model d'Anthropic: conflicte d'interessos."}</p>
          </Card>
        </div>
      </div>
      <p className="disclaimer">Ningú pot saber per endavant què pujarà.</p>
    </>
  );
}
