import { useEffect, useRef, useState, type FormEvent } from 'react';
import { allTags, cleanTags, Note, type Kind } from '@inversions/shared';
import { todayLocal, type Data } from './data';
import { IconClose } from './icons';
import type { Put } from './screens/Moviments';

export type Remove = (k: Kind, keys: string[]) => Promise<void>;
export const saveError = (e: unknown) => ((e as { code?: string })?.code === '23514' ? "La base de dades encara no accepta aquestes dades: falta executar 0004_open_kinds.sql a l'editor SQL de Supabase." : "No s'ha pogut desar. Comprova la connexió.");

/** Tags and note of a company or fund. Emptying both deletes the row. */
export function NoteDialog({ id, name, data, put, remove, onClose }: { id: string; name: string; data: Data; put: Put; remove: Remove; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const now = data.notes.find((n) => n.id === id);
  const [tags, setTags] = useState(now?.tags ?? []);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState(now?.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const known = cleanTags([...allTags(data.notes), ...tags]);
  const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase());
  // Use the spelling that already exists.
  const add = () => { const t = cleanTags([typed])[0]; if (t && !has(t)) setTags([...tags, known.find((k) => k.toLowerCase() === t.toLowerCase()) ?? t]); setTyped(''); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = Note.safeParse({ id, tags: cleanTags([...tags, typed]), note: note.trim(), updated: todayLocal() });
    if (!next.success) return setError('Com a màxim, 12 etiquetes de 40 caràcters i una nota de 2.000.');
    setBusy(true); setError('');
    try {
      if (next.data.tags.length || next.data.note) await put('notes', [next.data]);
      else if (now) await remove('notes', [id]);
      onClose();
    } catch (x) { setError(saveError(x)); setBusy(false); }
  };
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="note-title">
      <form className="dialog-body" onSubmit={submit}>
        <div className="dialog-head"><h2 id="note-title">{name}</h2><button type="button" className="icon-btn" aria-label="Tanca" onClick={onClose}><IconClose /></button></div>
        {known.length > 0 && <div className="chips" role="group" aria-label="Etiquetes">{known.map((t) => <button key={t} type="button" className="chip" aria-pressed={has(t)} onClick={() => setTags(has(t) ? tags.filter((x) => x.toLowerCase() !== t.toLowerCase()) : [...tags, t])}>{t}</button>)}</div>}
        <div className="add-tag">
          <label className="field">Etiqueta nova<input value={typed} maxLength={40} placeholder="Per exemple: llarg termini" onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && typed.trim()) { e.preventDefault(); add(); } }} /></label>
          <button type="button" className="btn" onClick={add} disabled={!typed.trim()}>Afegeix</button>
        </div>
        <label className="field">Nota<textarea rows={5} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Per què la tens, què vols vigilar…" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel·la</button><button className="btn primary" disabled={busy}>{busy ? 'Desant…' : 'Desa'}</button></div>
      </form>
    </dialog>
  );
}
