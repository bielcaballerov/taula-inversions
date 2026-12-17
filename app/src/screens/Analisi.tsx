import { accountValue, capUsage, goalMonths, groupHoldings, holdings, netWorth, stockCap, type Group } from '@inversions/shared';
import type { Data } from '../data';
import { Arc } from '../Arc';
import { holdingColors, HoldingAvatar, TYPES, TypeAvatar } from '../brand';
import { Card, Tabs, TopBar, WeightRow, type WeightItem } from '../ui';
import { ViewSelect, type ViewProps } from '../views';
import { dmy, duration, eur, eur0, pct } from '../format';
import { AnalysisList } from './Analisis';
import { Dividends } from './Dividends';
import { Fons } from './Fons';
import { Impostos } from './Impostos';
import { Rendiment } from './Rendiment';

export const ANALISI_TABS: [string, string][] = [['#/analisi', 'Posicions'], ['#/analisi/rendiment', 'Rendiment'], ['#/analisi/dividends', 'Dividends'], ['#/analisi/fons', 'Dins dels fons'], ['#/analisi/impostos', 'Impostos'], ['#/analisi/tipus', "Tipus d'actiu"], ['#/analisi/tema', 'Tema'], ['#/analisis', 'Empreses']];

export function Analisi({ data, full: whole, picked, onPick, tab, today }: ViewProps & { data: Data; full: Data; tab: string; today: string }) {
  const list = holdings(data.accounts, data.owned, data.prices);
  const color = holdingColors(holdings(whole.accounts, whole.owned, whole.prices)); // same colour in every view
  const bar = <TopBar title="Anàlisi"><ViewSelect data={whole} picked={picked} onPick={onPick} /></TopBar>;
  const cfg = data.config[0];
  const total = list.reduce((s, h) => s + h.value, 0);

  if (tab === 'empreses') return <><TopBar title="Anàlisi" /><Tabs label="Anàlisi" items={ANALISI_TABS} current="#/analisis" /><AnalysisList data={data} /></>;

  if (tab === 'rendiment') return <>{bar}<Tabs label="Anàlisi" items={ANALISI_TABS} current="#/analisi/rendiment" /><Rendiment data={data} today={today} /></>;

  if (tab === 'dividends') return <>{bar}<Tabs label="Anàlisi" items={ANALISI_TABS} current="#/analisi/dividends" /><Dividends data={data} today={today} /></>;

  if (tab === 'fons') return <>{bar}<Tabs label="Anàlisi" items={ANALISI_TABS} current="#/analisi/fons" /><Fons data={data} today={today} /></>;

  if (tab === 'impostos') return <><TopBar title="Anàlisi" /><Tabs label="Anàlisi" items={ANALISI_TABS} current="#/analisi/impostos" /><Impostos data={whole} today={today} /></>;

  const rows = (groups: Group[], make: (g: Group, i: number) => Pick<WeightItem, 'icon' | 'name' | 'color' | 'href'>) => groups.map((g, i) => ({ id: g.id, raw: g.value, value: eur(g.value), share: g.share, ...make(g, i) }));
  const theme = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  const items = tab === 'tipus'
    ? rows(groupHoldings(list, (h) => h.type), (g) => { const t = g.id as keyof typeof TYPES; return { icon: <TypeAvatar type={t} />, name: TYPES[t].label, color: TYPES[t].color }; })
    : tab === 'tema'
      ? rows(groupHoldings(list, (h) => (h.ticker ? `t:${cfg?.themes[h.ticker] ?? 'Sense tema'}` : h.type)), (g, i) => { const t = g.items[0]!.type; return { icon: <TypeAvatar type={t} />, name: g.id.startsWith('t:') ? theme(g.id.slice(2)) : TYPES[t].label, color: g.id.startsWith('t:') ? `var(--p${(i + 2) % 9})` : TYPES[t].color }; })
      : rows(groupHoldings(list, (h) => h.id), (g) => { const h = g.items[0]!; return { icon: <HoldingAvatar h={h} color={color(h.id)} size={36} />, name: h.type === 'efectiu' ? `Efectiu, ${h.name}` : h.name, color: color(h.id), href: h.ticker ? `#/empresa/${encodeURIComponent(h.ticker)}` : undefined }; });

  const worth = netWorth(whole.accounts, whole.owned, whole.prices);
  const monthly = whole.accounts.reduce((s, a) => s + a.monthly, 0);
  const cap = cfg ? stockCap(cfg) : 0;
  const use = capUsage(whole.owned, whole.plan, cap);
  const g2 = whole.accounts.find((a) => a.id === cfg?.goals.g2acc);
  const full = Math.max(cap, use.invested + use.pending);
  const n = list.filter((h) => h.type !== 'efectiu').length;
  return (
    <>
      {bar}
      <Tabs label="Anàlisi" items={ANALISI_TABS} current={tab === 'posicions' ? '#/analisi' : `#/analisi/${tab}`} />
      <div className="split">
        <div className="stack">
          <div className="arc-card">
            <Arc key={tab} label="Pes de cada part" segments={items.map((x) => ({ id: x.id, label: x.name, value: x.raw, color: x.color, aria: `${x.name}: ${pct(x.share, false)}`, detail: <><strong>{pct(x.share, false)}</strong><span className="arc-change">{x.value}</span></> }))}>
              <strong className="mid">{tab === 'posicions' ? `${n} ${n === 1 ? 'posició' : 'posicions'}` : `${items.length} ${tab === 'tema' ? (items.length === 1 ? 'grup' : 'grups') : 'tipus'}`}</strong>
              <span className="arc-label">{eur(total)}</span>
            </Arc>
          </div>
          {tab === 'tema' && <p className="chart-note">Cada acció va amb el seu tema. Els fons són diversificats i porten també empreses d'aquests temes a dins: mira-ho a <a href="#/analisi/fons">Dins dels fons</a>.</p>}
          <Card>{items.map(({ raw: _, ...x }) => <WeightRow key={x.id} {...x} />)}{!items.length && <p className="muted">Encara no hi ha cap posició.</p>}</Card>
        </div>
        <div className="stack">
          {cfg && (
            <Card title="Sostre d'accions" aside={<b>{eur0(cap)}</b>} note={use.invested > cap ? `Has posat ${eur0(use.invested - cap)} per sobre del sostre.` : undefined}>
              <div className="stackbar" role="img" aria-label={`${eur0(use.invested)} posats, ${eur0(use.pending)} en trams pendents i ${eur0(use.free)} lliures`}><u style={{ width: `${(use.invested / full) * 100}%`, background: 'var(--p0)' }} /><u style={{ width: `${(use.pending / full) * 100}%`, background: 'var(--p4)' }} /></div>
              <dl className="legend"><div><dt><i style={{ background: 'var(--p0)' }} />Posat</dt><dd>{eur0(use.invested)}</dd></div><div><dt><i style={{ background: 'var(--p4)' }} />Trams pendents</dt><dd>{eur0(use.pending)}</dd></div><div><dt><i />Lliure</dt><dd>{eur0(use.free)}</dd></div></dl>
            </Card>
          )}
          {cfg && <Goal name={`Objectiu de ${eur0(cfg.goals.netWorth)}`} current={worth} target={cfg.goals.netWorth}
            note={monthly > 0 ? `Amb ${eur0(monthly)} al mes i sense comptar rendiments: uns ${duration(goalMonths(cfg.goals.netWorth, worth, monthly)!)}.` : 'Sense aportacions mensuals no es pot estimar quan hi arribaràs.'} />}
          {cfg?.goals.g2name && cfg.goals.g2target && <Goal name={`${cfg.goals.g2name}, ${eur0(cfg.goals.g2target)}`} current={g2 ? accountValue(g2, whole.owned, data.prices) : worth} target={cfg.goals.g2target}
            note={`${g2 ? `Compte: ${g2.name}. ` : ''}${cfg.goals.g2date ? `Data objectiu: ${dmy(cfg.goals.g2date)}.` : ''}`} />}
        </div>
      </div>
    </>
  );
}

function Goal({ name, current, target, note }: { name: string; current: number; target: number; note: string }) {
  const p = Math.min(100, (current / target) * 100);
  return (
    <Card title={name} aside={<b>{pct(p, false)}</b>} note={note || undefined}>
      <div className="stackbar" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} aria-label={name}><u style={{ width: `${p}%`, background: 'var(--accent)' }} /></div>
    </Card>
  );
}
