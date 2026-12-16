import { useEffect, useRef, useState, type FormEvent } from 'react';
import { capUsage, daysBetween, expectedDividends, holdings, monthlyPurchases, PlanTranche, stockCap, type CalendarEvent } from '@inversions/shared';
import type { Data } from '../data';
import { Bars } from '../Bars';
import { holdingColors, TickerAvatar } from '../brand';
import { IconClose } from '../icons';
import { Card, Tile, TopBar } from '../ui';
import { dayMonth, eur, eur0, MONTH_NAMES, parseNum, showNum, weekdayDay } from '../format';

const STATUSES = ['Pendent', 'Fet', 'Descartat'] as const;

export function Pla({ data, today, put }: { data: Data; today: string; put: (k: 'plan', t: PlanTranche[]) => Promise<void> }) {
  const [editing, setEditing] = useState<PlanTranche | 'new' | null>(null);
  const cfg = data.config[0];
  const fee = cfg?.rules.fee ?? 0;
  const byDate = (a: PlanTranche, b: PlanTranche) => (a.fromDate ?? '9999').localeCompare(b.fromDate ?? '9999');
  const pending = data.plan.filter((t) => t.status === 'Pendent').sort(byDate);
  const need = pending.reduce((s, t) => s + t.amount + fee, 0);
  const cash = data.accounts.filter((a) => a.type === 'accions').reduce((s, a) => s + a.cash, 0);
  const monthly = data.accounts.reduce((s, a) => s + a.monthly, 0);
  const use = cfg ? capUsage(data.owned, data.plan, stockCap(cfg)) : null;
  const next = pending.find((t) => t.fromDate);
  const inDays = next ? daysBetween(today, next.fromDate!) : 0;
  const color = holdingColors(holdings(data.accounts, data.owned, data.prices));
  const name = (t: string) => [...data.purchases, ...data.plan].find((x) => x.ticker === t)?.company ?? t;
  const months = monthlyPurchases(data.purchases, data.plan, today);
  const groups = new Map<string, PlanTranche[]>();
  for (const t of pending) { const k = t.fromDate?.slice(0, 7) ?? ''; groups.set(k, [...(groups.get(k) ?? []), t]); }
  // Only what the companies have announced: estimates stay in the Dividends tab.
  const announced = expectedDividends(data.dividends, data.purchases, data.movements, today).filter((d) => !d.estimate).flatMap((d) => [
    ...(d.ex > today ? [{ date: d.ex, ticker: d.ticker, label: `${name(d.ticker)}: qui en té d'abans d'aquest dia cobra el dividend` }] : []),
    ...(d.payKnown ? [{ date: d.pay, ticker: d.ticker, label: `${name(d.ticker)}: paga el dividend, ${eur(d.gross)} bruts aproximadament` }] : []),
  ]);
  const events: CalendarEvent[] = ([...(cfg?.events ?? []), ...announced] as CalendarEvent[]).filter((e) => e.date >= today).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));

  const row = (t: PlanTranche) => (
    <button key={t.id} className="row" onClick={() => setEditing(t)}>
      <TickerAvatar ticker={t.ticker} />
      <span className="row-main"><span className="name">{t.company}, tram {t.tranche}</span><span className="sub">{t.condition}</span>{t.note && <span className="sub">{t.note}</span>}</span>
      <span className="row-end"><span className="name">{eur0(t.amount)}</span><span className="sub">{t.fromDate ? dayMonth(t.fromDate) : 'Sense data'}</span></span>
    </button>
  );

  return (
    <>
      <TopBar title="Pla de compres" />
      <dl className="tiles four">
        <Tile label="Trams pendents" value={eur0(use?.pending ?? need)} />
        <Tile label="Lliure fins al sostre" value={use ? eur0(use.free) : 'Sense sostre'} tone="accent" />
        <Tile label="Aportació mensual" value={eur0(monthly)} />
        <Tile label="Proper tram" value={!next ? 'Cap data' : inDays < 0 ? 'Ja toca' : inDays === 0 ? 'Avui' : inDays === 1 ? 'Demà' : dayMonth(next.fromDate!)} />
      </dl>
      <div className="split">
        <div className="stack">
          {months.length > 0 && <Card title="Compres d'accions" note="Per mes, amb comissions. Ratllat: trams pendents amb data."><Bars months={months} color={color} name={name} /></Card>}
          <Card title="Trams pendents" aside={<button className="accent" onClick={() => setEditing('new')}>Nou tram</button>}
            note={pending.length ? `Calen ${eur(need)} amb comissions i tens ${eur(cash)} per a accions. ${need > cash ? `Hi falten ${eur(need - cash)}.` : `En sobren ${eur(cash - need)}.`}` : undefined}>
            {pending.length === 0 && <p className="muted">No hi ha cap tram pendent. Crea'n un amb «Nou tram».</p>}
            {[...groups].map(([k, list]) => (
              <div key={k} className="month">
                <div className="month-head"><h3>{k ? `${MONTH_NAMES[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}` : 'Amb condició'}</h3><b className="accent-text">{eur0(list.reduce((s, t) => s + t.amount, 0))}</b></div>
                <div className="month-line" aria-hidden="true">{list.map((t) => <i key={t.id} style={{ flex: t.amount, background: color(t.ticker) }} />)}</div>
                {list.map(row)}
              </div>
            ))}
          </Card>
          <a className="btn" href="#/capital">Simular capital nou</a>
        </div>
        <div className="stack">
          <Card title="Properes dates">
            {events.length === 0 && <p className="muted">No hi ha dates guardades. Les afegeix Claude quan fas servir /noticies-borsa, i els dividends anunciats hi surten sols.</p>}
            {events.map((e) => (
              <div key={e.date + e.label} className="row">
                {e.ticker ? <TickerAvatar ticker={e.ticker} size={36} /> : <span className="avatar plain" style={{ width: 36, height: 36 }} aria-hidden="true">{Number(e.date.slice(8))}</span>}
                <span className="row-main"><span className="name">{e.date === today ? 'Avui' : weekdayDay(e.date)}{e.time ? `, ${e.time}` : ''}</span><span className="sub">{e.label}</span></span>
              </div>
            ))}
          </Card>
          {(['Fet', 'Descartat'] as const).map((st) => {
            const list = data.plan.filter((t) => t.status === st).sort(byDate);
            return list.length > 0 && <Card key={st} title={st === 'Fet' ? 'Trams fets' : 'Trams descartats'}>{list.map(row)}</Card>;
          })}
        </div>
      </div>
      {editing && <TrancheDialog tranche={editing === 'new' ? null : editing} data={data} onClose={() => setEditing(null)} onSave={(t) => put('plan', [t])} />}
    </>
  );
}

function TrancheDialog({ tranche, data, onClose, onSave }: { tranche: PlanTranche | null; data: Data; onClose: () => void; onSave: (t: PlanTranche) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [f, setF] = useState({
    ticker: tranche?.ticker ?? '', company: tranche?.company ?? '', tranche: tranche?.tranche ?? '', amount: showNum(tranche?.amount),
    fromDate: tranche?.fromDate ?? '', condition: tranche?.condition ?? '', status: tranche?.status ?? 'Pendent', note: tranche?.note ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const companyOf = (t: string) => [...data.purchases, ...data.watch, ...data.plan].find((x) => x.ticker === t)?.company;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = {
      id: tranche?.id ?? `t-${f.ticker.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}`,
      ticker: f.ticker.trim().toUpperCase(), company: f.company.trim(), tranche: f.tranche.trim(), amount: parseNum(f.amount),
      condition: f.condition.trim(), status: f.status, ...(f.fromDate && { fromDate: f.fromDate }), ...(f.note.trim() && { note: f.note.trim() }),
    };
    const ok = PlanTranche.safeParse(next);
    if (!ok.success) return setError("Revisa les dades: calen el ticker, l'empresa, el nom del tram (p. ex. \"2 de 4\") i un import més gran que 0.");
    setSaving(true);
    try { await onSave(ok.data); onClose(); } catch { setError("No s'ha pogut desar. Comprova la connexió."); setSaving(false); }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="t-title">
      <form className="dialog-body" onSubmit={submit}>
        <div className="dialog-head">
          <h2 id="t-title">{tranche ? `${tranche.company}, tram ${tranche.tranche}` : 'Nou tram'}</h2>
          <button type="button" className="icon-btn" aria-label="Tanca" onClick={onClose}><IconClose /></button>
        </div>
        <div className="grid2">
          <label className="field">Ticker<input value={f.ticker} required onChange={(e) => { const t = e.target.value.toUpperCase(); setF({ ...f, ticker: t, company: f.company || companyOf(t) || '' }); }} /></label>
          <label className="field">Empresa<input value={f.company} required onChange={set('company')} /></label>
        </div>
        <div className="grid2">
          <label className="field">Tram<input value={f.tranche} placeholder="2 de 4" required onChange={set('tranche')} /></label>
          <label className="field">Import (€)<input inputMode="decimal" value={f.amount} required onChange={set('amount')} /></label>
        </div>
        <div className="grid2">
          <label className="field">Data mínima<input type="date" value={f.fromDate} onChange={set('fromDate')} /><small>Buida si depèn d'una condició</small></label>
          <label className="field">Estat<select value={f.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        <label className="field">Condició<textarea value={f.condition} onChange={set('condition')} /></label>
        <label className="field">Nota<input value={f.note} onChange={set('note')} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel·la</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Desant…' : 'Desa'}</button>
        </div>
      </form>
    </dialog>
  );
}
