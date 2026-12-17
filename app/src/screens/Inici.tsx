import { useState } from 'react';
import { ChevronRight, Clock, Pencil, User } from 'lucide-react';
import { alerts, daysBetween, dividendNet, isDividend, matchSales, groupHoldings, holdings, netWorthSeries, performanceSeries, periodSlice, totals, STALE_DAYS, type Account, type SeriesPoint } from '@inversions/shared';
import type { Data } from '../data';
import { AccountDialog } from '../AccountDialog';
import { Arc } from '../Arc';
import { Chart } from '../Chart';
import { holdingColors, TYPES, TypeAvatar } from '../brand';
import { IconAlert } from '../icons';
import { Badge, Card, PERIODS, Periods, Select, Tile, TopBar, WeightRow, type Period } from '../ui';
import { ViewSelect, type ViewProps } from '../views';
import { dayMonth, dmy, eur, eur0, pct, signedEur, tone } from '../format';
import { HoldingRow } from './Cartera';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Inici({ data, full, picked, onPick, today, put, status }: ViewProps & { data: Data; full: Data; today: string; put: (k: 'accounts', a: Account[]) => Promise<void>; status: string }) {
  const [period, setPeriod] = useState<Period>('Màx');
  const [view, setView] = useState('accions');
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const [editing, setEditing] = useState<Account | null>(null);
  const { accounts, prices, plan, purchases, movements, daily: history } = data;
  const cfg = data.config[0];

  const color = holdingColors(holdings(full.accounts, full.owned, prices)); // same colour in every view
  const list = holdings(accounts, data.owned, prices);
  const { realized } = matchSales(purchases, movements), dividends = movements.filter(isDividend);
  const realizedGain = realized.reduce((s, r) => s + r.gain, 0);
  const t = totals(list);
  const groups = groupHoldings(list, (h) => h.type);
  const of = (type: string) => totals(list.filter((h) => h.type === type));
  const stocks = of('accions'), funds = of('fons'), cash = of('efectiu').value;

  const perf = performanceSeries(purchases, prices, history, today, movements);
  const worth = netWorthSeries(accounts, purchases, prices, history, today, movements);
  if (worth.length) worth[worth.length - 1] = { d: today, v: t.value };
  // Without a price from today, "today" would read as "nothing moved", which nobody knows.
  const noToday = period === 'Avui' && !purchases.some((x) => prices.some((q) => q.ticker === x.ticker && q.asOf === today));
  const cut = periodSlice(worth, today, PERIODS[period]);
  const move = cut.length > 1 && !noToday ? cut.at(-1)!.v - cut[0]!.v : null;
  const movePct = move !== null && stocks.value - move > 0 ? (move / (stocks.value - move)) * 100 : null;
  const series = periodSlice(view === 'accions' ? perf : worth, today, PERIODS[period]);
  const shown = scrub ?? series.at(-1);
  const chartTone = series.length ? tone(view === 'accions' ? series.at(-1)!.v : series.at(-1)!.v - series[0]!.v) : '';

  const summary = [...data.summaries].sort((a, b) => b.date.localeCompare(a.date))[0];
  const next = plan.filter((x) => x.status === 'Pendent' && x.fromDate).sort((a, b) => a.fromDate!.localeCompare(b.fromDate!))[0];
  const inDays = next ? daysBetween(today, next.fromDate!) : 0;
  const stale = accounts.filter((a) => daysBetween(a.asOf, today) > STALE_DAYS && (a.items.length > 0 || a.cash !== 0));
  // The stale accounts already have their own line with an edit button.
  const warnings = cfg ? alerts({ accounts: full.accounts, purchases: full.owned, prices, plan: full.plan, config: cfg, today }).filter((w) => w.kind !== 'antic' || w.message.startsWith('El preu')) : [];
  const positionsCount = list.filter((h) => h.type !== 'efectiu').length;
  const kinds = groups.filter((g) => g.id !== 'efectiu').length;

  return (
    <>
      <TopBar start={<><h1 className="sr-only">Inici</h1><a className="icon-btn round" href="#/perfil" aria-label="El teu compte"><User size={18} aria-hidden="true" /></a></>}>
        <ViewSelect data={full} picked={picked} onPick={onPick} />
      </TopBar>
      {status !== 'live' && <p className="status" role="status">{status === 'offline' ? 'Sense connexió, dades guardades' : status === 'loading' ? 'Carregant…' : "No s'han pogut carregar les dades"}</p>}
      <Periods value={period} onChange={(p) => { setPeriod(p); setScrub(null); }} />

      <div className="split">
        <div className="stack">
          <div className="arc-card">
            <Arc key={picked} label={`Cartera: ${eur(t.value)}`} segments={list.map((h) => ({
              id: h.id, label: h.type === 'efectiu' ? `Efectiu, ${h.name}` : h.name, value: h.value, color: color(h.id), aria: `${h.name}: ${eur(h.value)}, ${pct((t.value > 0 ? h.value / t.value : 0) * 100, false)} del total`,
              detail: <><strong>{eur(h.value)}</strong><span className="arc-change">{pct((t.value > 0 ? h.value / t.value : 0) * 100, false)} del total</span></>,
            }))}>
              <strong>{eur(t.value)}</strong>
              {period === 'Màx'
                ? t.pct !== null && <span className="arc-change"><span className={tone(t.gain)}>{signedEur(t.gain)}</span><Badge v={t.pct} /></span>
                : move !== null && stocks.value > 0 ? <span className="arc-change"><span className={tone(move)}>{signedEur(move)}</span>{movePct !== null && <Badge v={movePct} />}</span> : <span className="arc-change muted">Sense dades</span>}
            </Arc>
            <p className="arc-foot">{noToday && purchases.length > 0 ? "Encara no hi ha preus d'avui." : period === 'Màx' || move === null || !stocks.value
              ? [plural(kinds, "tipus d'actiu", "tipus d'actiu"), plural(positionsCount, 'posició', 'posicions')].join(', ') + (cash > 0 ? ' i efectiu' : '')
              : `Moviment de les accions des del ${dayMonth(cut[0]!.d).replace(/\.$/, '')}. Els fons no tenen historial.`}</p>
          </div>

          {stale.length > 0 && (
            <div className="sync">
              {stale.map((a) => (
                <button key={a.id} onClick={() => setEditing(full.accounts.find((x) => x.id === a.id) ?? null)}>
                  <span className="avatar warn-tone" aria-hidden="true"><Clock size={16} /></span>
                  <span className="row-main"><b>{a.name}</b><span className="muted small">Dades del {dmy(a.asOf)}, cal actualitzar-les</span></span>
                  <Pencil size={17} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {next && (
            <a className="banner" href="#/pla">
              <span><b>{inDays < 0 ? 'Tens pendent' : inDays === 0 ? 'Avui toca' : inDays === 1 ? 'Demà toca' : `El ${dayMonth(next.fromDate!)} toca`} el <em>tram {next.tranche}</em></b><span>{next.company}, {eur0(next.amount)}</span></span>
              <ChevronRight size={26} aria-hidden="true" />
            </a>
          )}

          <dl className="tiles">
            <Tile label="Hi has posat" value={t.invested === 0 && t.unknown.length ? 'No se sap' : eur(t.invested)} />
            <Tile label="Efectiu" value={eur(cash)} />
            {stocks.pct !== null && <Tile label="Accions" value={signedEur(stocks.gain)} tone={tone(stocks.gain)} badge={stocks.pct} />}
            {realized.length > 0 && <Tile label="Guany realitzat" value={signedEur(realizedGain)} tone={tone(realizedGain)} />}
            {dividends.length > 0 && <Tile label="Dividends nets" value={eur(dividends.reduce((s, d) => s + dividendNet(d), 0))} />}
            {funds.pct !== null && <Tile label="Fons" value={signedEur(funds.gain)} tone={tone(funds.gain)} badge={funds.pct} />}
          </dl>
          {t.unknown.length > 0 && <p className="chart-note">Els guanys no compten {t.unknown.map((h) => h.name).join(', ')}: {t.unknown.some((h) => !h.priced) ? 'falta el preu o el que hi has posat' : 'falta saber què hi has posat'}.</p>}
          {warnings.length > 0 && <div className="alert" role="note"><IconAlert /><ul>{warnings.map((w) => <li key={w.message}>{w.message}</li>)}</ul></div>}
        </div>

        <div className="stack">
          {summary && daysBetween(summary.date, today) <= 8 && <Card title={summary.title} aside={<a className="accent" href="#/noticies/resum">Llegir-lo</a>} note={`Resum del ${dayMonth(summary.date)}, escrit per Claude.`}><p className="detail clamp">{summary.body}</p></Card>}
          {purchases.length > 0 && (
            <Card title="Rendiment" aside={<Select small label="Què mostra el gràfic" value={view} onChange={(v) => { setView(v); setScrub(null); }} options={[['accions', 'Accions'], ['patrimoni', 'Patrimoni']]} />}
              note={`${view === 'accions' ? 'Comissions incloses. Els cercles són les teves compres.' : 'Només es mouen les accions: els fons i el bitcoin no tenen historial.'}${perf.length < 15 ? ` De moment hi ha ${perf.length} dies amb preu.` : ''}`}>
              <div className="perf-head"><span className="muted small">{view === 'accions' ? `Guany sobre el que has posat${realized.length || dividends.length ? ', amb vendes i dividends' : ''}` : 'Valor'}{shown ? `, ${shown.d === today ? 'avui' : dayMonth(shown.d)}` : ''}</span>{shown && (view === 'accions' ? <Badge v={shown.v} /> : <b>{eur(shown.v)}</b>)}</div>
              <Chart points={series} tone={chartTone as 'gain' | 'loss' | ''} baseline={view === 'accions' ? 0 : undefined} height={210} area format={(v) => (view === 'accions' ? pct(v) : eur0(v))} onScrub={setScrub}
                markers={view === 'accions' ? [...new Set(purchases.map((p) => p.date))] : []} label={view === 'accions' ? `Rendiment de les accions: ${pct(series.at(-1)?.v ?? 0)}.` : `Patrimoni: ${eur(t.value)}.`} />
              <a className="accent" href="#/analisi/rendiment">Compara-ho amb un índex</a>
            </Card>
          )}
          <Card title="Tipus d'actiu">
            {groups.map((g) => { const type = g.id as keyof typeof TYPES; return <WeightRow key={g.id} id={g.id} icon={<TypeAvatar type={type} />} name={TYPES[type].label} value={eur(g.value)} share={g.share} color={TYPES[type].color} href="#/cartera" />; })}
          </Card>
          <Card className="desktop-only" title="Posicions" aside={<a className="accent" href="#/cartera">Veure-les totes</a>}>
            {list.slice(0, 5).map((h) => <HoldingRow key={h.id} h={h} color={color(h.id)} onEdit={() => setEditing(full.accounts.find((a) => a.id === h.accountId) ?? null)} />)}
          </Card>
        </div>
      </div>
      {editing && <AccountDialog account={editing} onClose={() => setEditing(null)} onSave={(a) => put('accounts', [a])} />}
    </>
  );
}
