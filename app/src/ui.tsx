import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ArrowLeft, ChevronDown, Search, Settings } from 'lucide-react';
import { num, tone } from './format';

/** Change pill: arrow for the eye, sign for screen readers. */
export const Badge = ({ v }: { v: number }) => (
  <span className={`badge ${tone(Math.round(v * 100))}`}><span aria-hidden="true">{v >= 0 ? '↑' : '↓'} </span><span className="sr-only">{v >= 0 ? '+' : '−'}</span>{num(Math.abs(v))} %</span>
);

export const Tile = ({ label, value, badge, tone: t = '' }: { label: string; value: string; badge?: number | null; tone?: string }) => (
  <div className="tile"><dt>{label}</dt><dd><span className={t}>{value}</span>{badge !== undefined && badge !== null && <Badge v={badge} />}</dd></div>
);

export const PERIODS = { Avui: 1, '1S': 7, '1M': 30, '3M': 91, '1A': 365, 'Màx': null } as const;
export type Period = keyof typeof PERIODS;
const LONG: Record<Period, string> = { Avui: 'Avui', '1S': 'Una setmana', '1M': 'Un mes', '3M': 'Tres mesos', '1A': 'Un any', 'Màx': 'Màxim' };
export function Periods({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <div className="periods" role="group" aria-label="Període">
      {(Object.keys(PERIODS) as Period[]).map((p) => <button key={p} aria-pressed={p === value} aria-label={`${p}: ${LONG[p]}`} onClick={() => onChange(p)}>{p}</button>)}
    </div>
  );
}

export function Select({ label, value, onChange, options, small }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; small?: boolean }) {
  return (
    <span className={small ? 'select small' : 'select'}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}

export const openSearch = () => dispatchEvent(new Event('open-search'));

/** Title bar of a main screen. `back` turns it into a sub-screen. */
export function TopBar({ title, back, start, children }: { title?: string; back?: { to: string; label: string }; start?: ReactNode; children?: ReactNode }) {
  return (
    <header className="topbar">
      {back && <a className="icon-btn" href={back.to} aria-label={`Torna a ${back.label}`}><ArrowLeft size={18} aria-hidden="true" /></a>}
      {start}
      {title && <h1 className="title">{title}</h1>}
      <div className="actions">
        <button className="icon-btn" aria-label="Cerca" onClick={openSearch}><Search size={18} aria-hidden="true" /></button>
        {children}
        <a className="icon-btn" href="#/ajustos" aria-label="Ajustos"><Settings size={18} aria-hidden="true" /></a>
      </div>
    </header>
  );
}

export function Tabs({ label, items, current }: { label: string; items: [string, string][]; current: string }) {
  const ref = useRef<HTMLElement>(null);
  // Phones cut the row of tabs: bring the open one into view without moving the page.
  useEffect(() => {
    const nav = ref.current, tab = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [current]);
  return <nav ref={ref} className="tabs" aria-label={label}>{items.map(([href, l]) => <a key={href} href={href} aria-current={href === current ? 'page' : undefined}>{l}</a>)}</nav>;
}

export function Card({ title, aside, note, children, className = '' }: { title?: string; aside?: ReactNode; note?: ReactNode; children?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section className={`section ${className}`} aria-labelledby={title ? id : undefined}>
      {title && <div className="section-head"><h2 id={id}>{title}</h2>{aside}</div>}
      {children}
      {note && <p className="chart-note">{note}</p>}
    </section>
  );
}

export interface WeightItem { id: string; icon: ReactNode; name: string; value: string; share: number; color: string; href?: string }
/** Icon, name, amount and a thin bar with the % underneath. */
export function WeightRow({ icon, name, value, share, color, href }: WeightItem) {
  const inner = <>{icon}<span className="weight-main"><span className="weight-top"><b>{name}</b><b>{value}</b></span><span className="weight-bar"><i><u style={{ width: `${Math.min(100, share)}%`, background: color }} /></i><span>{num(share)} %</span></span></span></>;
  return href ? <a className="weight" href={href}>{inner}</a> : <div className="weight">{inner}</div>;
}
