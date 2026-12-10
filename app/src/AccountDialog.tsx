import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Account } from '@inversions/shared';
import { IconClose } from './icons';
import { todayLocal } from './data';
import { parseNum as parse, showNum as show } from './format';

export function AccountDialog({ account, onClose, onSave }: { account: Account; onClose: () => void; onSave: (a: Account) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [cash, setCash] = useState(show(account.cash));
  const [monthly, setMonthly] = useState(show(account.monthly));
  const [asOf, setAsOf] = useState(account.asOf);
  const [items, setItems] = useState(account.items.map((i) => ({ name: i.name, invested: show(i.invested), value: show(i.value) })));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { ref.current?.showModal(); }, []);
  const touched = () => setAsOf(todayLocal()); // new values are from today unless the user says otherwise

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = {
      ...account, asOf, cash: parse(cash), monthly: parse(monthly),
      items: items.map((i) => ({ name: i.name, invested: i.invested.trim() === '' ? null : parse(i.invested), value: parse(i.value) })),
    };
    const nums = [next.cash, next.monthly, ...next.items.flatMap((i) => [i.value, i.invested ?? 0])];
    if (nums.some(Number.isNaN)) return setError('Hi ha algun import que no és un número.');
    const ok = Account.safeParse(next);
    if (!ok.success) return setError("Revisa les dades: l'aportació no pot ser negativa i la data ha de ser vàlida.");
    setSaving(true);
    try { await onSave(ok.data); onClose(); } catch { setError("No s'ha pogut desar. Comprova la connexió."); setSaving(false); }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="acc-title">
      <form className="dialog-body" onSubmit={submit}>
        <div className="dialog-head">
          <h2 id="acc-title">{account.name}</h2>
          <button type="button" className="icon-btn" aria-label="Tanca" onClick={onClose}><IconClose /></button>
        </div>
        <div className="grid2">
          <label className="field">Efectiu (€)<input inputMode="decimal" value={cash} onChange={(e) => { setCash(e.target.value); touched(); }} /></label>
          <label className="field">Aportació mensual (€)<input inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} /></label>
        </div>
        {items.map((it, i) => (
          <div className="item-group" key={it.name}>
            <b>{it.name}</b>
            <div className="grid2">
              <label className="field">Valor actual (€)<input inputMode="decimal" value={it.value} onChange={(e) => { setItems(items.map((x, j) => (j === i ? { ...x, value: e.target.value } : x))); touched(); }} /></label>
              <label className="field">Invertit (€)<input inputMode="decimal" value={it.invested} placeholder="No ho sé" onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, invested: e.target.value } : x)))} /></label>
            </div>
          </div>
        ))}
        <label className="field">Data de les dades<input type="date" value={asOf} max={todayLocal()} onChange={(e) => setAsOf(e.target.value)} /><small>Es posa la d'avui quan canvies un valor.</small></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel·la</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Desant…' : 'Desa'}</button>
        </div>
      </form>
    </dialog>
  );
}
