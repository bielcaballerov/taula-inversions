import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { SeriesPoint } from '@inversions/shared';

interface Props {
  points: SeriesPoint[];
  tone: 'gain' | 'loss' | '';
  label: string;
  height?: number;
  /** Dates to mark with a ring (purchases). */
  markers?: string[];
  /** Value drawn as a dashed reference line (e.g. 0 %). */
  baseline?: number;
  onScrub?: (p: SeriesPoint | null) => void;
}

const W = 1000; // viewBox width; the SVG stretches horizontally, strokes stay crisp with non-scaling-stroke
const PAD = 12;

export function Chart({ points, tone, label, height = 190, markers = [], baseline, onScrub }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length) return <div className="chart-empty" style={{ height }}>Encara no hi ha prou dades per dibuixar el gràfic.</div>;

  const t = points.map((p) => Date.parse(p.d));
  const t0 = t[0]!, t1 = t.at(-1)!;
  const vals = points.map((p) => p.v).concat(baseline ?? []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const x = (i: number) => (t1 === t0 ? (i / Math.max(points.length - 1, 1)) * W : ((t[i]! - t0) / (t1 - t0)) * W);
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (height - 2 * PAD);
  const d = points.length === 1
    ? `M0 ${y(points[0]!.v)} H${W}`
    : points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');

  const pick = (i: number | null) => { setHover(i); onScrub?.(i === null ? null : points[i]!); };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - fx) < Math.abs(x(best) - fx)) best = i; });
    pick(best);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const cur = hover ?? points.length - 1;
    pick(Math.min(points.length - 1, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1))));
  };

  const pos = (i: number) => ({ left: `${(x(i) / W) * 100}%`, top: y(points[i]!.v) });
  const end = hover ?? points.length - 1;

  return (
    <div
      className={`chart ${tone}`} style={{ height }} tabIndex={0} role="img" aria-label={label}
      onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => pick(null)} onKeyDown={onKey} onBlur={() => pick(null)}
    >
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
        {baseline !== undefined && <line x1="0" x2={W} y1={y(baseline)} y2={y(baseline)} className="chart-base" vectorEffect="non-scaling-stroke" />}
        <path d={d} className="chart-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {markers.map((m) => {
        const i = points.findIndex((p) => p.d === m);
        return i < 0 ? null : <span key={m} className="chart-marker" style={pos(i)} />;
      })}
      {hover !== null && <span className="chart-cursor" style={{ left: pos(hover).left }} />}
      <span className="chart-dot" style={pos(end)} />
    </div>
  );
}
