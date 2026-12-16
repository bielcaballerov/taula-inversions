const eurFmt = new Intl.NumberFormat('ca-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions);
const numFmt = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: 2 });

export const eur = (n: number) => eurFmt.format(n);
const eur0Fmt = new Intl.NumberFormat('ca-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' } as Intl.NumberFormatOptions);
/** Whole euros with the thousands dot always on: "1.504 €". */
export const eur0 = (n: number) => eur0Fmt.format(n);
/** Signed amount, with a real minus sign: "+406,41 €", "−42,11 €". */
export const signedEur = (n: number) => (n >= 0 ? '+' : '−') + eurFmt.format(Math.abs(n));
export const pct = (n: number, signed = true) => (signed ? (n >= 0 ? '+' : '−') : '') + numFmt.format(Math.abs(n)) + ' %';
export const num = (n: number) => numFmt.format(n);
/** Fractions of a share matter: up to four decimals. */
export const shares = (n: number) => n.toLocaleString('ca-ES', { maximumFractionDigits: 4 });
export const tone = (n: number) => (n > 0 ? 'gain' : n < 0 ? 'loss' : '');

// Written out because Intl's ca-ES short forms ("9 de des.", "dc., 9 de des.") are longer than the design wants.
const MONTHS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
export const MONTH_NAMES = ['Gener', 'Febrer', 'Març', 'Abril', 'Maig', 'Juny', 'Juliol', 'Agost', 'Setembre', 'Octubre', 'Novembre', 'Desembre'];
const DAYS = ['dg.', 'dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.'];
const at = (d: string) => new Date(d + 'T12:00:00');
/** "9 des." */
export const dayMonth = (d: string) => `${at(d).getDate()} ${MONTHS[at(d).getMonth()]}`;
/** "9 des.", or "9 des. 2025" when the dates around it span more than 300 days */
export const dayIn = (d: string, from: string, to: string) => dayMonth(d) + (Date.parse(to) - Date.parse(from) > 300 * 86_400_000 ? ` ${d.slice(0, 4)}` : '');
/** "dt. 15 des." */
export const weekdayDay = (d: string) => `${DAYS[at(d).getDay()]} ${dayMonth(d)}`;
/** "14/10/2026" */
export const dmy = (d: string) => d.split('-').reverse().join('/');

export function duration(months: number) {
  const y = Math.floor(months / 12), m = months % 12;
  const ys = y ? `${y} ${y === 1 ? 'any' : 'anys'}` : '';
  const ms = m ? `${m} ${m === 1 ? 'mes' : 'mesos'}` : '';
  return [ys, ms].filter(Boolean).join(' i ') || '0 mesos';
}

export const initials = (name: string) =>
  name.split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || name.slice(0, 2).toUpperCase();

/** Form inputs accept "1.234,56", "1234,56" or "1234.56". NaN when empty or not a number. */
export const parseNum = (s: string) => {
  const t = s.trim().replace(/\s|€/g, '');
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return t === '' || !Number.isFinite(n) ? NaN : n;
};
export const showNum = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
