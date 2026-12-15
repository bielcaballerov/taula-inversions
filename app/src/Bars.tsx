import type { MonthBar } from '@inversions/shared';
import { eur0 } from './format';

const SHORT = ['Gen.', 'Febr.', 'Març', 'Abr.', 'Maig', 'Juny', 'Jul.', 'Ag.', 'Set.', 'Oct.', 'Nov.', 'Des.'];

/** Stacked bars of money put in per month; dashed blocks are pending tranches. */
export function Bars({ months, color, name }: { months: MonthBar[]; color: (ticker: string) => string; name: (ticker: string) => string }) {
  const max = Math.max(...months.map((m) => m.total), 1);
  return (
    <ol className="bars" aria-label="Compres per mes">
      {months.map((m) => (
        <li key={m.month}>
          <span className="sr-only">{m.parts.map((p) => `${name(p.ticker)} ${eur0(p.amount)}${p.pending ? ' pendent' : ''}`).join(', ') || 'Res'}</span>
          <div className="bars-col" aria-hidden="true">
            {m.total > 0 && <b>{eur0(m.total)}</b>}
            {[...m.parts].reverse().map((p) => <i key={p.ticker + p.pending} title={`${name(p.ticker)}: ${eur0(p.amount)}${p.pending ? ', pendent' : ''}`} className={p.pending ? 'pending' : ''} style={{ height: (p.amount / max) * 150, ['--c' as string]: color(p.ticker) }} />)}
          </div>
          <span>{SHORT[Number(m.month.slice(5)) - 1]}</span>
        </li>
      ))}
    </ol>
  );
}
