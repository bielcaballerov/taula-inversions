import { useEffect, useRef } from 'react';
import { fetchFinnhubPrices, planPriceUpdate, positions, usMarketOpen, type Entity, type Kind } from '@inversions/shared';
import { DEMO, type Data, type Status } from './data';

// The user's own Finnhub key lives only on this device (never in Supabase or the repo); kept across sign-outs.
export const KEY_STORAGE = 'inversions:finnhub-key';
const LAST_RUN = 'inversions:quotes-at';
const EVERY_MS = 15 * 60 * 1000;
const LIVE_MS = 55 * 1000; // a bit under a minute so a 5 s tick doesn't push it to 65 s

export const getKey = () => localStorage.getItem(KEY_STORAGE) ?? '';
export const setKey = (k: string) => (k ? localStorage.setItem(KEY_STORAGE, k) : localStorage.removeItem(KEY_STORAGE));

type Put = <K extends Kind>(kind: K, items: Entity[K][]) => Promise<void>;

/** Fetches prices for owned and followed tickers and writes them. Returns a message in Catalan. */
export async function refreshPrices(data: Data, put: Put, key: string) {
  const tickers = [...new Set([...positions(data.purchases, data.prices).map((p) => p.ticker), ...data.watch.map((w) => w.ticker)])];
  if (!tickers.length) return { ok: true, message: 'No hi ha cap empresa per actualitzar.' };
  try {
    const { prices, missing } = await fetchFinnhubPrices(tickers, key);
    const names = new Map<string, string>();
    for (const x of [...data.watch, ...data.purchases]) names.set(x.ticker, x.company);
    const plan = planPriceUpdate(data.prices, names, prices);
    if (plan.rows.length) await put('prices', plan.rows);
    if (plan.history.length) await put('history', plan.history);
    localStorage.setItem(LAST_RUN, String(Date.now()));
    const parts = [`Preus actualitzats: ${plan.updated.length ? plan.updated.join(', ') : 'cap'}.`];
    if (missing.length) parts.push(`Finnhub no té cotització de ${missing.join(', ')}: s'actualitzen amb /cartera o a mà.`);
    return { ok: true, message: parts.join(' ') };
  } catch (e) {
    const why = e instanceof Error ? e.message : '';
    return {
      ok: false,
      message: why === 'key' ? 'Finnhub no accepta la clau. Revisa-la.'
        : why === 'limit' ? "S'ha arribat al límit del pla gratuït de Finnhub. Torna-ho a provar d'aquí a un minut."
        : why === 'fx' ? "No s'ha pogut obtenir el tipus de canvi del BCE. No s'ha desat cap preu."
        : "No s'han pogut obtenir els preus. Comprova la connexió.",
    };
  }
}

/**
 * Refreshes prices quietly while the app is open: every minute during the US market session,
 * otherwise on opening if the last run was over 15 minutes ago. Paused while the app is hidden.
 */
export function useAutoQuotes(data: Data, status: Status, put: Put) {
  const latest = useRef({ data, put });
  latest.current = { data, put }; // the timer must see current prices, or the "never back in time" check uses stale ones

  useEffect(() => {
    if (DEMO || status !== 'live') return;
    const tick = () => {
      if (document.hidden || !getKey()) return;
      const wait = usMarketOpen(new Date()) ? LIVE_MS : EVERY_MS;
      if (Date.now() - Number(localStorage.getItem(LAST_RUN) ?? 0) < wait) return;
      localStorage.setItem(LAST_RUN, String(Date.now())); // claim the run first so two tabs or a re-render don't both fire
      refreshPrices(latest.current.data, latest.current.put, getKey());
    };
    tick();
    const timer = setInterval(tick, 5_000); // cheap check; the real call happens at most once a minute
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [status]);
}
