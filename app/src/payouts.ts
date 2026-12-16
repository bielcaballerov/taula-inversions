import { useEffect, useRef } from 'react';
import { daysBetween, fetchPayouts, type Entity, type Kind, type Payouts } from '@inversions/shared';
import { DEMO, todayLocal, type Data, type Status } from './data';

// The user's own Alpha Vantage key: only on this device, like the other two.
const KEY = 'inversions:alphavantage-key';
const NEXT_RUN = 'inversions:payouts-next';
const PER_RUN = 20; // the free plan allows 25 calls a day, one per company
const EVERY = 7; // days: companies announce dividends weeks ahead
const HOUR = 3_600_000;

export const getPayoutsKey = () => localStorage.getItem(KEY) ?? '';
export const setPayoutsKey = (k: string) => { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY); localStorage.removeItem(NEXT_RUN); };

/** Companies not checked this week: the ones held now first, then those once held, then the watchlist. */
export function neededPayouts(data: Data, today: string): string[] {
  const fresh = new Set(data.dividends.filter((d) => daysBetween(d.fetched, today) < EVERY).map((d) => d.ticker));
  return [...new Set([...data.owned, ...data.purchases, ...data.watch].map((x) => x.ticker))].filter((t) => !fresh.has(t));
}

type Put = <K extends Kind>(kind: K, items: Entity[K][]) => Promise<void>;
const wait = (n: number) => localStorage.setItem(NEXT_RUN, String(Date.now() + n));

/** Downloads the dividends of the companies that need it and stores them. Returns a message in Catalan. */
export async function refreshPayouts(data: Data, put: Put): Promise<{ ok: boolean; message: string }> {
  const today = todayLocal(), need = neededPayouts(data, today);
  if (!need.length) return { ok: true, message: 'Els dividends ja són al dia.' };
  wait(HOUR); // claim the run first so two tabs don't spend the same calls
  const store = async (rows: Payouts[]) => { if (rows.length) await put('dividends', rows); };
  try {
    const rows = await fetchPayouts(need.slice(0, PER_RUN), getPayoutsKey(), today);
    await store(rows);
    const left = need.length - rows.length, paying = rows.filter((r) => r.items.length).length;
    if (left) wait(24 * HOUR);
    return { ok: true, message: [`${rows.length === 1 ? 'Una empresa consultada' : `${rows.length} empreses consultades`}: ${paying === 0 ? 'cap amb dividends' : `${paying} amb dividends`}.`, left > 0 && `En falten ${left}: continuarà demà, perquè el pla gratuït té un límit diari.`].filter(Boolean).join(' ') };
  } catch (e) {
    const err = e as { message?: string; code?: string; payouts?: Payouts[] };
    let code = err.code;
    try { await store(err.payouts ?? []); } catch (x) { code = (x as { code?: string }).code; }
    if (code === '23514') { wait(24 * HOUR); return { ok: false, message: "La base de dades encara no accepta els dividends de les empreses: falta executar 0004_open_kinds.sql a l'editor SQL de Supabase." }; }
    if (err.message === 'limit') { wait(24 * HOUR); return { ok: false, message: `S'ha arribat al límit diari del pla gratuït d'Alpha Vantage.${err.payouts?.length ? ` S'han desat ${err.payouts.length} empreses.` : ''} Continuarà demà.` }; }
    return {
      ok: false,
      message: err.message === 'key' ? 'Alpha Vantage no accepta la clau. Revisa-la.'
        : err.message === 'fx' ? "No s'ha pogut obtenir el tipus de canvi del BCE. No s'ha desat res."
        : "No s'han pogut descarregar els dividends. Comprova la connexió.",
    };
  }
}

/** Checks for new dividends while the app is open: each company once a week. */
export function useAutoPayouts(data: Data, status: Status, put: Put) {
  const latest = useRef({ data, put });
  latest.current = { data, put };
  useEffect(() => {
    if (DEMO || status !== 'live') return;
    const tick = () => {
      if (document.hidden || !getPayoutsKey() || Date.now() < Number(localStorage.getItem(NEXT_RUN) ?? 0)) return;
      if (neededPayouts(latest.current.data, todayLocal()).length) void refreshPayouts(latest.current.data, latest.current.put);
    };
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, [status]);
}
