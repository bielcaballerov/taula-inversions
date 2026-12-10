import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PlanTranche } from '@inversions/shared';
import type { Data } from '../data';
import { BackBar } from '../BackBar';
import { IconClose } from '../icons';
import { dayMonth, eur, parseNum, showNum } from '../format';

const STATUSES = ['Pendent', 'Fet', 'Descartat'] as const;

export function Pla({ data, put }: { data: Data; put: (k: 'plan', t: PlanTranche[]) => Promise<void> }) {
  const [editing, setEditing] = useState<PlanTranche | 'new' | null>(null);
  const fee = data.config[0]?.rules.fee ?? 0;
  const pending = data.plan.filter((t) => t.status === 'Pendent');
  const need = pending.reduce((s, t) => s + t.amount + fee, 0);
  const cash = data.accounts.filter((a) => a.type === 'accions').reduce((s, a) => s + a.cash, 0);
  const byDate = (a: PlanTranche, b: PlanTranche) => (a.fromDate ?? '9999').localeCompare(b.fromDate ?? '9999');

  return (
    <>
      <BackBar to="#/cartera" label="Cartera" title="Pla de compres" />

      <div className="card">
        <div className="card-head"><strong>Pendent</strong><span>{eur(need)} amb comissions</span></div>
        <p>Efectiu disponible per a accions: {eur(cash)}. {need > cash ? `Hi falten ${eur(need - cash)}.` : `En sobren ${eur(cash - need)}.`}</p>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={() => setEditing('new')}>Nou tram</button>
        <a className="btn" href="#/capital" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Simular capital nou</a>
      </div>

      {STATUSES.map((st) => {
        const list = data.plan.filter((t) => t.status === st).sort(byDate);
        if (!list.length) return null;
        return (
          <section key={st} className="section" aria-labelledby={`h-${st}`}>
            <div className="section-head"><h2 id={`h-${st}`}>{st === 'Pendent' ? 'Pendents' : st === 'Fet' ? 'Fets' : 'Descartats'}</h2></div>
            {list.map((t) => {
              const [day, month] = t.fromDate ? dayMonth(t.fromDate).split(' ') : ['—', 'sense data'];
              return (
                <button key={t.id} className="row" onClick={() => setEditing(t)} aria-label={`Editar ${t.company}, tram ${t.tranche}`}>
                  <span className="plan-date"><b>{day}</b><span>{month}</span></span>
                  <span className="row-main">
                    <span className="name" style={{ fontSize: 15 }}>{t.company} · tram {t.tranche}</span>
                    <span className="sub">{t.condition}</span>
                    {t.note && <span className="sub">{t.note}</span>}
                  </span>
                  <span className="name" style={{ fontSize: 15 }}>{eur(t.amount)}</span>
                </button>
              );
            })}
          </section>
        );
      })}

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
          <h2 id="t-title">{tranche ? `${tranche.company} · tram ${tranche.tranche}` : 'Nou tram'}</h2>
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
