import { initials } from './format';

/**
 * Round 40 px company icon. Tickers of up to three letters fit; longer ones don't at 13 px, so it
 * shows the company's initials (like the accounts on Inici) and the ticker goes in the row's subtitle.
 */
export function TickerAvatar({ ticker, company }: { ticker: string; company?: string }) {
  const label = ticker.length <= 3 ? ticker : company && company !== ticker ? initials(company) : ticker[0]!;
  return <span className="avatar" aria-hidden="true">{label}</span>;
}
