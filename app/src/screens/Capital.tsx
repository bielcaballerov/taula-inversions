import { useState } from 'react';
import { positions, simulateCapital } from '@inversions/shared';
import type { Data } from '../data';
import { BackBar } from '../BackBar';
import { eur, parseNum, pct } from '../format';

export function Capital({ data }: { data: Data }) {
  const cfg = data.config[0];
  const pos = positions(data.purchases, data.prices);
  const values = Object.fromEntries(pos.map((p) => [p.ticker, p.value ?? 0]));
  const names = new Map<string, string>();
  for (const x of [...data.purchases, ...data.watch]) names.set(x.ticker, x.company);
  const candidates = [...names.keys()];
  const [amount, setAmount] = useState('500');
  // null until the user touches a chip: data may still be loading on first render.
  const [picked, setChosen] = useState<string[] | null>(null);
  const chosen = picked ?? pos.map((p) => p.ticker);

  if (!cfg) return <><BackBar to="#/pla" label="Pla de compres" title="Capital nou" /><p className="muted">Falta la configuració.</p></>;
  const capital = parseNum(amount);
  const sim = Number.isFinite(capital) && capital > 0 ? simulateCapital(values, chosen, capital, cfg.rules) : null;
  const toggle = (t: string) => setChosen(chosen.includes(t) ? chosen.filter((x) => x !== t) : [...chosen, t]);

  return (
    <>
      <BackBar to="#/pla" label="Pla de compres" title="Capital nou" />
      <p className="note">Una simulació de les teves regles, no una recomanació. Decideixes tu si compres, què i quan.</p>

      <label className="field">Si afegeixo (€)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field" style={{ marginBottom: 8 }}>Repartir entre</legend>
        <div className="chips">
          {candidates.map((t) => <button key={t} type="button" className="chip" aria-pressed={chosen.includes(t)} onClick={() => toggle(t)}>{names.get(t)}</button>)}
        </div>
      </fieldset>

      <p className="detail">
        Regles: cap empresa per sobre del {cfg.rules.maxWeight} % de les accions, com a màxim el {cfg.rules.capPct} % del capital nou per empresa,
        trams d'almenys {eur(cfg.rules.minTranche)} i {eur(cfg.rules.fee)} de comissió per operació. Primer s'omplen les posicions més petites.
      </p>

      {sim && (
        <section className="section" aria-labelledby="h-sim" aria-live="polite">
          <div className="section-head"><h2 id="h-sim">Repartiment</h2></div>
          {sim.allocations.length === 0 && <p className="muted">Amb aquestes regles no es pot fer cap tram.</p>}
          {sim.allocations.map((a) => (
            <div key={a.ticker} className="row">
              <span className="avatar" aria-hidden="true" style={{ letterSpacing: '-0.02em' }}>{a.ticker.slice(0, 4)}</span>
              <div className="row-main">
                <span className="name">{names.get(a.ticker)}</span>
                <span className="sub">Ara {eur(values[a.ticker] ?? 0)} · després {eur(a.valueAfter)} ({pct(a.weightAfter, false)} de les accions)</span>
              </div>
              <div className="row-end"><span className="name">{eur(a.amount)}</span><span className="sub">inclou {eur(a.fee)} de comissió</span></div>
            </div>
          ))}
          {sim.left > 0 && <p className="detail" style={{ marginTop: 10 }}><b>Sense repartir: {eur(sim.left)}.</b> Les regles no permeten posar-ho en aquestes empreses (per pes, límit per empresa o tram mínim). Pot quedar com a efectiu o anar als fons.</p>}
          {pos.some((p) => p.weight !== null && p.weight > cfg.rules.maxWeight && chosen.includes(p.ticker)) && (
            <p className="detail" style={{ marginTop: 6 }}>Les empreses que ja passen del {cfg.rules.maxWeight} % no reben res.</p>
          )}
        </section>
      )}
    </>
  );
}
