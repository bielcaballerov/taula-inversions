// Stroke icons, 24×24, currentColor. Decorative: labels come from the surrounding text.
const P = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const IconHome = () => <svg {...P}><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg>;
export const IconChart = () => <svg {...P}><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>;
export const IconNews = () => <svg {...P}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></svg>;
export const IconEye = () => <svg {...P}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
export const IconUser = () => <svg {...P}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></svg>;
export const IconAlert = () => <svg {...P} width={20} height={20}><path d="M12 3l10 18H2z" /><path d="M12 10v4M12 18h.01" /></svg>;
export const IconClose = () => <svg {...P} width={20} height={20}><path d="M6 6l12 12M18 6L6 18" /></svg>;

/** The app's mark (the logo without its tile), in the current text colour. */
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg className="mark" viewBox="112 98 288 316" width={(size * 288) / 316} height={size} aria-hidden="true" fill="currentColor">
      <rect x="112" y="314" width="72" height="100" rx="36" opacity=".45" />
      <rect x="220" y="250" width="72" height="164" rx="36" opacity=".7" />
      <rect x="328" y="186" width="72" height="228" rx="36" />
      <circle cx="364" cy="126" r="28" />
    </svg>
  );
}
