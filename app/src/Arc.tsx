import { useState, type KeyboardEvent, type ReactNode } from 'react';

export interface ArcSegment { id: string; label: string; value: number; color: string; /** Shown in the middle when picked */ detail: ReactNode; aria: string }

const R = 160, r = 134, CX = 170, CY = 164;
const at = (radius: number, f: number) => {
  const a = Math.PI * (1 - f);
  return `${(CX + radius * Math.cos(a)).toFixed(2)} ${(CY - radius * Math.sin(a)).toFixed(2)}`;
};
/** Ring slice between two fractions of the half circle, with a constant gap between neighbours. */
function slice(f0: number, f1: number) {
  const g = (radius: number) => Math.min(1 / (Math.PI * radius), (f1 - f0) / 3);
  return `M${at(R, f0 + g(R))}A${R} ${R} 0 0 1 ${at(R, f1 - g(R))}L${at(r, f1 - g(r))}A${r} ${r} 0 0 0 ${at(r, f0 + g(r))}Z`;
}

/** Half ring of the portfolio. Tapping a piece shows it in the middle; tapping again goes back to the total. */
export function Arc({ segments, children, label }: { segments: ArcSegment[]; children: ReactNode; label: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const list = segments.filter((s) => s.value > 0);
  const sum = list.reduce((s, x) => s + x.value, 0);
  const sel = list.find((s) => s.id === picked);
  const toggle = (id: string) => setPicked((p) => (p === id ? null : id));
  const onKey = (e: KeyboardEvent, id: string) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(id); } else if (e.key === 'Escape') setPicked(null); };
  let acc = 0;
  return (
    <div className="arc" role="group" aria-label={label}>
      <svg viewBox="0 0 340 168">
        {!list.length && <path d={slice(0, 1)} fill="var(--track)" />}
        {list.map((s) => {
          const f0 = acc / sum; acc += s.value;
          return <path key={s.id} d={slice(f0, acc / sum)} fill={s.color} className={sel && sel.id !== s.id ? 'arc-seg dim' : 'arc-seg'}
            role="button" tabIndex={0} aria-pressed={sel?.id === s.id} aria-label={s.aria} onClick={() => toggle(s.id)} onKeyDown={(e) => onKey(e, s.id)} />;
        })}
      </svg>
      <div className="arc-mid" aria-live="polite">{sel ? <><span className="arc-label">{sel.label}</span>{sel.detail}</> : children}</div>
    </div>
  );
}
