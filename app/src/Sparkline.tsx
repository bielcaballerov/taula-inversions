import type { SeriesPoint } from '@inversions/shared';

/** Tiny trend glyph next to a written value; decorative, so hidden from screen readers. */
export function Sparkline({ points, tone }: { points: SeriesPoint[]; tone: string }) {
  if (points.length < 2) return <span className="spark" aria-hidden="true" />;
  const W = 72, H = 28, P = 3;
  const vs = points.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs) || lo + 1;
  const t = points.map((p) => Date.parse(p.d)), t0 = t[0]!, t1 = t.at(-1)!;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${(((t[i]! - t0) / (t1 - t0 || 1)) * W).toFixed(1)} ${(P + (1 - (p.v - lo) / (hi - lo || 1)) * (H - 2 * P)).toFixed(1)}`).join(' ');
  return <svg className={`spark ${tone}`} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path d={d} /></svg>;
}
