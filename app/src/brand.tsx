import { siAnthropic, siBitcoin, siGitlab, siGoogle, siNvidia, siSpacex } from 'simple-icons';
import { Bitcoin, Building2, Landmark, Package, Wallet } from 'lucide-react';
import type { Holding } from '@inversions/shared';

const LOGOS: Record<string, { path: string; bg: string; fg: string }> = {
  NVDA: { path: siNvidia.path, bg: '#76b900', fg: '#fff' }, SPCX: { path: siSpacex.path, bg: '#101318', fg: '#fff' }, ANT: { path: siAnthropic.path, bg: '#d97757', fg: '#1b1210' },
  GOOGL: { path: siGoogle.path, bg: '#4285f4', fg: '#fff' }, GTLB: { path: siGitlab.path, bg: '#fc6d26', fg: '#fff' }, BTC: { path: siBitcoin.path, bg: '#f7931a', fg: '#fff' },
};

function Logo({ ticker, size }: { ticker: string; size: number }) {
  const l = LOGOS[ticker]!;
  return <span className="avatar" style={{ background: l.bg, color: l.fg, width: size, height: size }} aria-hidden="true"><svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="currentColor"><path d={l.path} /></svg></span>;
}

/** Round company logo, or its ticker when there is none. */
export function TickerAvatar({ ticker, size = 40 }: { ticker: string; size?: number }) {
  if (LOGOS[ticker]) return <Logo ticker={ticker} size={size} />;
  return <span className="avatar plain" style={{ width: size, height: size, fontSize: ticker.length > 4 ? 9 : 11 }} aria-hidden="true">{ticker.slice(0, 5)}</span>;
}

export const TYPES = {
  fons: { label: 'Fons indexats', color: 'var(--p0)', Icon: Landmark }, accions: { label: 'Accions', color: 'var(--p3)', Icon: Building2 },
  efectiu: { label: 'Efectiu', color: 'var(--p5)', Icon: Wallet }, cripto: { label: 'Cripto', color: 'var(--p7)', Icon: Bitcoin }, altres: { label: 'Altres', color: 'var(--p1)', Icon: Package },
} as const satisfies Record<Holding['type'], unknown>;

export function TypeAvatar({ type, size = 36 }: { type: Holding['type']; size?: number }) {
  const { color, Icon } = TYPES[type];
  return <span className="avatar" style={{ background: color, width: size, height: size }} aria-hidden="true"><Icon size={size * 0.5} /></span>;
}

export function HoldingAvatar({ h, color, size = 40 }: { h: Holding; color: string; size?: number }) {
  if (h.ticker) return <TickerAvatar ticker={h.ticker} size={size} />;
  if (h.type === 'cripto' && /bitcoin|btc/i.test(h.name)) return <Logo ticker="BTC" size={size} />;
  if (h.type === 'efectiu') return <span className="avatar" style={{ background: color, width: size, height: size }} aria-hidden="true"><Wallet size={size * 0.48} /></span>;
  return <span className="avatar" style={{ background: color, width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">{h.name[0]}</span>;
}

/** Colours follow the order of the whole portfolio, so a holding keeps its colour on every screen and filter. */
export function holdingColors(all: Holding[]) {
  const map = new Map(all.map((h, i) => [h.id, `var(--p${i % 9})`]));
  return (id: string) => map.get(id) ?? 'var(--text2)';
}
