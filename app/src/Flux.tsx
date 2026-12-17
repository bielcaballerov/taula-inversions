import { useState } from 'react';
import type { MonthFlow } from '@inversions/shared';
import { eur, MONTH_NAMES } from './format';

const PARTS = [['buys', 'Compres', 'var(--p2)'], ['contributions', 'Aportacions', 'var(--p4)'], ['sales', 'Vendes', 'var(--p7)'], ['dividends', 'Dividends', 'var(--accent)']] as const;
const HEIGHT = 150;

/** Money put in above the line, money back below it. Tapping a month shows its figures. */
export function Flux({ months }: { months: MonthFlow[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const top = Math.max(...months.map((m) => m.put)), bottom = Math.max(...months.map((m) => m.back));
  const px = (v: number) => (v > 0 ? Math.max(3, (v / (top + bottom || 1)) * HEIGHT) : 0);
  const month = months.find((m) => m.month === picked);
  const sum = (k: (typeof PARTS)[number][0] | 'put' | 'back') => (month ? month[k] : months.reduce((s, m) => s + m[k], 0));
  const name = (k: string) => `${MONTH_NAMES[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;
  return (
    <>
      <p className="perf-head" aria-live="polite"><span className="muted small">{month ? name(month.month) : months.length === 1 ? 'Aquest mes' : `${months.length} mesos`}</span><span className="small flux-sum"><span>Posat <b>{eur(sum('put'))}</b></span><span>Recuperat <b>{eur(sum('back'))}</b></span></span></p>
      <div className="flux" role="group" aria-label="Flux de diners per mes">
        {months.map((m) => (
          <button key={m.month} type="button" aria-pressed={m.month === picked} onClick={() => setPicked(m.month === picked ? null : m.month)}>
            <span className="sr-only">{`${name(m.month)}: posat ${eur(m.put)}, recuperat ${eur(m.back)}`}</span>
            <span className="flux-up" style={{ height: px(top) + 8 }}>{(['contributions', 'buys'] as const).map((k) => m[k] > 0 && <i key={k} style={{ height: px(m[k]), background: PARTS.find((p) => p[0] === k)![2] }} />)}</span>
            <span className="flux-down" style={{ height: bottom > 0 ? px(bottom) + 8 : 0 }}>{(['sales', 'dividends'] as const).map((k) => m[k] > 0 && <i key={k} style={{ height: px(m[k]), background: PARTS.find((p) => p[0] === k)![2] }} />)}</span>
            <span aria-hidden="true">{MONTH_NAMES[Number(m.month.slice(5)) - 1]!.slice(0, months.length > 8 ? 1 : 3)}</span>
          </button>
        ))}
      </div>
      <dl className="legend flux-legend">{PARTS.map(([k, label, color]) => <div key={k}><dt><i style={{ background: color }} />{label}</dt><dd>{eur(sum(k))}</dd></div>)}</dl>
    </>
  );
}
