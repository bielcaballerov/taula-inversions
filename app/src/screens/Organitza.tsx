import { useEffect, useRef, useState, type FormEvent } from 'react';
import { allTags, filterPortfolio, holdings, openLots, View } from '@inversions/shared';
import type { Data } from '../data';
import { holdingColors, HoldingAvatar, TickerAvatar } from '../brand';
import { NoteDialog, saveError, type Remove } from '../NoteDialog';
import { IconClose } from '../icons';
import { Card, TopBar } from '../ui';
import { eur } from '../format';
import type { Put } from './Moviments';

const toggle = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);

export function Organitza({ data, put, remove, onPick }: { data: Data; put: Put; remove: Remove; onPick: (v: string) => void }) {
  const [note, setNote] = useState<{ id: string; name: string } | null>(null);
  const [view, setView] = useState<View | 'new' | null>(null);
  const list = holdings(data.accounts, data.owned, data.prices).filter((h) => h.type !== 'efectiu'), color = holdingColors(list);
  const owned = new Set(list.map((h) => h.ticker ?? h.name));
  const other = [...new Map([...data.watch, ...data.purchases].map((x) => [x.ticker, x.company]))].filter(([t]) => !owned.has(t));
  const value = (v: View) => { const c = filterPortfolio(data, v); return holdings(c.accounts, openLots(c.purchases, c.movements), data.prices).reduce((s, h) => s + h.value, 0); };
  const about = (v: View) => [v.accounts.length ? v.accounts.map((id) => data.accounts.find((a) => a.id === id)?.name ?? 'compte esborrat').join(', ') : 'Tots els comptes', v.tags.join(', ')].filter(Boolean).join('. ');
  const tagsOf = (id: string, ifNone: string) => { const n = data.notes.find((x) => x.id === id); return <>{n?.tags.length ? <span className="tags">{n.tags.map((t) => <span key={t} className="tag">{t}</span>)}</span> : !n?.note && <span className="sub">{ifNone}</span>}{n?.note && <span className="sub clamp">{n.note}</span>}</>; };
  return (
    <>
      <TopBar back={{ to: '#/cartera', label: 'Cartera' }} title="Etiquetes i vistes" />
      <Card title="Vistes desades" aside={<button className="accent" onClick={() => setView('new')}>Nova vista</button>} note="Una vista és una part de la cartera amb nom propi, com si fos una altra cartera. La tries a dalt d'Inici, Cartera i Anàlisi.">
        {data.views.length === 0 && <p className="muted">Encara no n'hi ha cap. En pots fer una, per exemple, amb només els fons o amb el que tens a llarg termini.</p>}
        {data.views.map((v) => (
          <div key={v.id} className="row">
            <span className="row-main"><span className="name">{v.name}</span><span className="sub">{about(v)}</span><span className="sub">{eur(value(v))}</span></span>
            <button className="btn small" onClick={() => setView(v)} aria-label={`Edita ${v.name}`}>Edita</button>
            <button className="btn small" onClick={() => { onPick(`v:${v.id}`); location.hash = '#/cartera'; }} aria-label={`Mostra ${v.name}`}>Mostra</button>
          </div>
        ))}
      </Card>
      <Card title="El que tens" note="Toca una fila per posar-hi etiquetes o una nota. Claude també ho pot llegir.">
        {list.length === 0 && <p className="muted">Encara no tens cap posició.</p>}
        {list.map((h) => <button key={h.id} className="row" onClick={() => setNote({ id: h.ticker ?? h.name, name: h.name })}><HoldingAvatar h={h} color={color(h.id)} /><span className="row-main"><span className="name">{h.name}</span>{tagsOf(h.ticker ?? h.name, 'Sense etiquetes')}</span></button>)}
      </Card>
      {other.length > 0 && <Card title="Altres empreses">{other.map(([t, c]) => <button key={t} className="row" onClick={() => setNote({ id: t, name: c })}><TickerAvatar ticker={t} /><span className="row-main"><span className="name">{c}</span>{tagsOf(t, 'Sense etiquetes')}</span></button>)}</Card>}
      {note && <NoteDialog {...note} data={data} put={put} remove={remove} onClose={() => setNote(null)} />}
      {view && <ViewDialog view={view === 'new' ? null : view} data={data} put={put} remove={remove} onClose={() => setView(null)} />}
    </>
  );
}

function ViewDialog({ view, data, put, remove, onClose }: { view: View | null; data: Data; put: Put; remove: Remove; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [name, setName] = useState(view?.name ?? '');
  const [accounts, setAccounts] = useState(view?.accounts ?? []);
  const [tags, setTags] = useState(view?.tags ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const all = [...new Set([...allTags(data.notes), ...tags])];
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); onClose(); } catch (e) { setError(saveError(e)); setBusy(false); } };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!accounts.length && !tags.length) return setError('Tria almenys un compte o una etiqueta.');
    const v = View.safeParse({ id: view?.id ?? `v-${Math.random().toString(36).slice(2, 10)}`, name, accounts, tags });
    if (!v.success) return setError('Posa-li un nom de fins a 40 caràcters.');
    void run(() => put('views', [v.data]));
  };
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="view-title">
      <form className="dialog-body" onSubmit={submit}>
        <div className="dialog-head"><h2 id="view-title">{view ? 'Edita la vista' : 'Nova vista'}</h2><button type="button" className="icon-btn" aria-label="Tanca" onClick={onClose}><IconClose /></button></div>
        <label className="field">Nom<input value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} placeholder="Per exemple: llarg termini" /></label>
        <div className="field" role="group" aria-label="Comptes">Comptes<div className="chips">{data.accounts.map((a) => <button key={a.id} type="button" className="chip" aria-pressed={accounts.includes(a.id)} onClick={() => setAccounts(toggle(accounts, a.id))}>{a.name}</button>)}</div><small>Si no en tries cap, hi entren tots.</small></div>
        <div className="field" role="group" aria-label="Etiquetes">Etiquetes{all.length ? <div className="chips">{all.map((t) => <button key={t} type="button" className="chip" aria-pressed={tags.includes(t)} onClick={() => setTags(toggle(tags, t))}>{t}</button>)}</div> : null}<small>{all.length ? "Amb etiquetes, l'efectiu no hi surt." : 'Encara no has posat cap etiqueta.'}</small></div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">{view && <button type="button" className="btn danger" disabled={busy} onClick={() => void run(() => remove('views', [view.id]))}>Esborra la vista</button>}<button className="btn primary" disabled={busy}>{busy ? 'Desant…' : 'Desa'}</button></div>
      </form>
    </dialog>
  );
}
