import { TickerAvatar } from '../brand';
import { useState, type FormEvent } from 'react';
import { Purchase, applyPurchase, de, DEFAULT_ACCOUNT, type Entity } from '@inversions/shared';
import { todayLocal, type Data } from '../data';
import { TopBar } from '../ui';
import { CarteraTabs } from './Cartera';
import { dmy, eur, num, parseNum, showNum } from '../format';

type Put = <K extends 'purchases' | 'accounts' | 'plan'>(k: K, items: Entity[K][]) => Promise<void>;

export function Compres({ data, put }: { data: Data; put: Put }) {
  const cfg = data.config[0];
  const stockAccounts = data.accounts.filter((a) => a.type === 'accions');
  const pending = data.plan.filter((t) => t.status === 'Pendent');
  const known = new Map<string, string>();
  for (const x of [...data.purchases, ...data.watch, ...data.plan]) known.set(x.ticker, x.company);

  const [planId, setPlanId] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [ticker, setTicker] = useState('');
  const [company, setCompany] = useState('');
  const [shares, setShares] = useState('');
  const [price, setPrice] = useState('');
  const [fee, setFee] = useState(showNum(cfg?.rules.fee ?? 1));
  const [accountId, setAccountId] = useState(stockAccounts[0]?.id ?? DEFAULT_ACCOUNT);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);

  const pickTranche = (id: string) => {
    setPlanId(id);
    const t = pending.find((x) => x.id === id);
    if (t) { setTicker(t.ticker); setCompany(t.company); }
  };
  const onTicker = (v: string) => {
    const t = v.toUpperCase().trim();
    setTicker(t);
    if (known.has(t)) setCompany(known.get(t)!);
  };

  const n = { shares: parseNum(shares), price: parseNum(price), fee: parseNum(fee) };
  const cost = n.shares * n.price + n.fee;
  const account = data.accounts.find((a) => a.id === accountId);
  const tranche = pending.find((t) => t.id === planId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setDone('');
    const purchase = {
      id: `p-${ticker.toLowerCase()}-${Math.random().toString(36).slice(2, 10)}`,
      date, ticker, company: company.trim(), shares: n.shares, price: n.price, fee: n.fee, accountId,
      ...(planId && { planId }), ...(note.trim() && { note: note.trim() }),
    };
    const ok = Purchase.safeParse(purchase);
    if (!ok.success) return setError('Revisa les dades: calen el ticker, l\'empresa, les accions i el preu (més grans que 0) i una data vàlida.');
    setSaving(true);
    try {
      const r = applyPurchase(data.accounts, data.plan, ok.data);
      await put('purchases', [ok.data]);
      await put('accounts', [r.account]);
      if (r.tranche) await put('plan', [r.tranche]);
      setDone(`Compra registrada: ${num(ok.data.shares)} accions ${de(ok.data.company)} per ${eur(r.cost)}. Efectiu restant a ${r.account.name}: ${eur(r.cashAfter)}.${r.cashAfter < 0 ? ' És negatiu: revisa l\'efectiu real del compte a Inici.' : ''}`);
      setPlanId(''); setShares(''); setPrice(''); setNote('');
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith('Unknown') ? 'El compte o el tram ja no existeixen.' : "No s'ha pogut desar. Comprova la connexió.");
    } finally { setSaving(false); }
  };

  const history = [...data.purchases].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <TopBar title="Cartera" />
      <CarteraTabs current="#/compres" />
      <div className="split">

      <form className="section form" onSubmit={submit} aria-labelledby="h-new">
        <h2 id="h-new">Registrar una compra</h2>
        {pending.length > 0 && (
          <label className="field">Tram del pla (opcional)
            <select value={planId} onChange={(e) => pickTranche(e.target.value)}>
              <option value="">Cap: compra fora del pla</option>
              {pending.map((t) => <option key={t.id} value={t.id}>{t.company}, tram {t.tranche}, {eur(t.amount)}</option>)}
            </select>
          </label>
        )}
        <div className="grid2">
          <label className="field">Ticker<input value={ticker} onChange={(e) => onTicker(e.target.value)} autoCapitalize="characters" required list="tickers" /></label>
          <label className="field">Empresa<input value={company} onChange={(e) => setCompany(e.target.value)} required /></label>
        </div>
        <datalist id="tickers">{[...known.keys()].map((t) => <option key={t} value={t}>{known.get(t)}</option>)}</datalist>
        <div className="grid2">
          <label className="field">Accions<input inputMode="decimal" value={shares} onChange={(e) => setShares(e.target.value)} required /><small>Admet fraccions: 2,691065</small></label>
          <label className="field">Preu per acció (€)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
        </div>
        <div className="grid2">
          <label className="field">Comissió (€)<input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} required /></label>
          <label className="field">Data<input type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} required /></label>
        </div>
        {stockAccounts.length > 1 && (
          <label className="field">Compte
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>{stockAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          </label>
        )}
        <label className="field">Nota (opcional)<input value={note} onChange={(e) => setNote(e.target.value)} /></label>

        {Number.isFinite(cost) && (
          <div>
            <div className="summary-line"><span>Total pagat</span><b>{eur(cost)}</b></div>
            {account && <div className="summary-line"><span>Efectiu després a {account.name}</span><b className={account.cash - cost < 0 ? 'loss' : ''}>{eur(account.cash - cost)}</b></div>}
            {tranche && Math.abs(cost - tranche.amount) > Math.max(5, tranche.amount * 0.05) && (
              <p className="detail">El tram preveia {eur(tranche.amount)} i aquesta compra és de {eur(cost)}.</p>
            )}
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {done && <p className="ok" role="status">{done}</p>}
        <button className="btn primary" disabled={saving}>{saving ? 'Desant…' : 'Registrar la compra'}</button>
      </form>

      <section className="section" aria-labelledby="h-hist">
        <div className="section-head"><h2 id="h-hist">Historial</h2></div>
        {history.length === 0 && <p className="muted">Encara no hi ha cap compra.</p>}
        {history.map((p) => {
          const t = data.plan.find((x) => x.id === p.planId);
          return (
            <div key={p.id} className="row">
              <TickerAvatar ticker={p.ticker} />
              <div className="row-main">
                <span className="name">{p.company}</span>
                <span className="sub">{dmy(p.date)}, {num(p.shares)} × {eur(p.price)}{t ? `, tram ${t.tranche}` : ''}{p.note ? `. ${p.note}` : ''}</span>
              </div>
              <div className="row-end"><span className="name">{eur(p.shares * p.price + p.fee)}</span><span className="sub">comissió {eur(p.fee)}</span></div>
            </div>
          );
        })}
      </section>
      </div>
    </>
  );
}
