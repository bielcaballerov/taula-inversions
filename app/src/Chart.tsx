import { useId, useState, type PointerEvent } from 'react';
import type { SeriesPoint } from '@inversions/shared';
import { dayIn, dmy, num } from './format';

interface Props {
  points: SeriesPoint[];
  tone: 'gain' | 'loss' | '';
  label: string;
  height?: number;
  /** Dates to mark with a ring (purchases). */
  markers?: string[];
  /** Value drawn as a dashed reference line (e.g. 0 %). */
  baseline?: number;
  /** Soft fill under the line */
  area?: boolean;
  /** Writes the highest and lowest value on the chart */
  format?: (v: number) => string;
  onScrub?: (p: SeriesPoint | null) => void;
  /** Other lines on the same scale, for comparison */
  lines?: { points: SeriesPoint[]; color: string; dashed?: boolean; name: string }[];
}

const W = 1000; // viewBox width; the SVG stretches horizontally, strokes stay crisp with non-scaling-stroke
const PAD = 22;

export function Chart({ points, tone, label, height = 190, markers = [], baseline, area, format, onScrub, lines = [] }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId();
  if (!points.length) return <div className="chart-empty" style={{ height }}>Encara no hi ha prou dades per dibuixar el gràfic.</div>;

  const t = points.map((p) => Date.parse(p.d));
  const t0 = t[0]!, t1 = t.at(-1)!;
  const vals = points.map((p) => p.v).concat(baseline ?? [], ...lines.map((l) => l.points.map((p) => p.v)));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const x = (i: number) => (t1 === t0 ? (i / Math.max(points.length - 1, 1)) * W : ((t[i]! - t0) / (t1 - t0)) * W);
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (height - 2 * PAD);
  const d = points.length === 1
    ? `M0 ${y(points[0]!.v)} H${W}`
    : points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');

  // With a baseline (0 %) the fill goes to it, whichever side the line is on.
  const floor = baseline === undefined ? height : y(baseline);
  const below = baseline !== undefined && points.at(-1)!.v < baseline;

  const pick = (i: number | null) => { setHover(i); onScrub?.(i === null ? null : points[i]!); };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - fx) < Math.abs(x(best) - fx)) best = i; });
    pick(best);
  };
  const say = (v: number) => format?.(v) || num(v);
  const spoken = (i: number) => [`${dmy(points[i]!.d)}: ${say(points[i]!.v)}`, ...lines.flatMap((l) => { const p = l.points.find((q) => q.d === points[i]!.d); return p ? `${l.name} ${say(p.v)}` : []; })].join(', ');

  const pos = (i: number) => ({ left: `${(x(i) / W) * 100}%`, top: y(points[i]!.v) });
  const end = hover ?? points.length - 1;

  return (
    <div>
    <div
      className={`chart ${tone}`} style={{ height }} {...(points.length < 2 && { role: 'img', 'aria-label': label })}
      onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => pick(null)}
    >
      {/* Invisible slider over the drawing: keyboards and screen readers go through it day by day. */}
      {points.length > 1 && <input type="range" min={0} max={points.length - 1} value={end} aria-label={label} aria-valuetext={spoken(end)} onChange={(e) => pick(Number(e.target.value))} onBlur={() => pick(null)} />}
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
        {baseline !== undefined && <line x1="0" x2={W} y1={y(baseline)} y2={y(baseline)} className="chart-base" vectorEffect="non-scaling-stroke" />}
        {area && points.length > 1 && (
          <>
            <defs><linearGradient id={gid} x1="0" x2="0" y1={below ? 1 : 0} y2={below ? 0 : 1}><stop offset="0" stopColor="currentColor" stopOpacity="0.28" /><stop offset="1" stopColor="currentColor" stopOpacity="0.02" /></linearGradient></defs>
            <path d={`${d} L${W} ${floor} L0 ${floor} Z`} fill={`url(#${gid})`} />
          </>
        )}
        {lines.map((l) => <path key={l.color} d={l.points.map((p, i) => `${i ? 'L' : 'M'}${(((Date.parse(p.d) - t0) / (t1 - t0 || 1)) * W).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ')} className="chart-line extra" style={{ stroke: l.color }} strokeDasharray={l.dashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" />)}
        <path d={d} className="chart-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {markers.map((m) => {
        const i = points.findIndex((p) => p.d === m);
        return i < 0 ? null : <span key={m} className="chart-marker" style={pos(i)} />;
      })}
      {format && hover === null && points.length > 2 && [Math.max(...points.map((p) => p.v)), Math.min(...points.map((p) => p.v))].map((v, k) => {
        const i = points.findIndex((p) => p.v === v), f = x(i) / W;
        return <span key={k} className="chart-peak" aria-hidden="true" style={{ top: y(v) + (k ? 8 : -24), left: `${f * 100}%`, transform: `translateX(${f < 0.15 ? 0 : f > 0.85 ? -100 : -50}%)` }}>{format(v)}</span>;
      })}
      {hover !== null && <span className="chart-cursor" style={{ left: pos(hover).left }} />}
      <span className="chart-dot" style={pos(end)} />
    </div>
    {points.length > 1 && <div className="chart-axis" aria-hidden="true"><span>{dayIn(points[0]!.d, points[0]!.d, points.at(-1)!.d)}</span><span>{dayIn(points.at(-1)!.d, points[0]!.d, points.at(-1)!.d)}</span></div>}
    </div>
  );
}
