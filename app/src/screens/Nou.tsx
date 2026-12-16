import { useState, type FormEvent } from 'react';
import { accountHolding, applyMovement, applyPurchase, cashChange, de, DEFAULT_ACCOUNT, isSale, matchSales, Movement, Purchase, sellable } from '@inversions/shared';
import { todayLocal, type Data } from '../data';
import { TopBar } from '../ui';
import { dmy, eur, parseNum, shares as showShares, showNum } from '../format';
import { Lots, type Put } from './Moviments';

const TYPES = { compra: 'Compra', venda: 'Venda', dividend: 'Dividend', aportacio: 'Aportació' } as const;
type Type = keyof typeof TYPES;
const BUTTON = { compra: 'Registrar la compra', venda: 'Registrar la venda', dividend: 'Registrar el dividend', aportacio: "Registrar l'aportació" };

/** One form for everything the user did with their broker. It only writes down: it never places an order. */
export function Nou({ data, put, type: initial, ticker: preset, day: paid, amount: paidGross }: { data: Data; put: Put; type: string | null; ticker?: string; day?: string; amount?: string }) {
  const type: Type = initial && initial in TYPES ? (initial as Type) : 'compra';
  const cfg = data.config[0];
  const stockAccounts = data.accounts.filter((a) => a.type === 'accions');
  const withItems = data.accounts.filter((a) => a.items.length > 0);
  const pending = data.plan.filter((t) => t.status === 'Pendent');
  const known = new Map<string, string>();
  for (const x of [...data.purchases, ...data.watch, ...data.plan]) known.set(x.ticker, x.company);

  const [planId, setPlanId] = useState('');
  const [date, setDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(paid ?? '') ? paid! : todayLocal());
  const [ticker, setTicker] = useState(preset ?? '');
  const [company, setCompany] = useState(known.get(preset ?? '') ?? '');
  const [shares, setShares] = useState('');
  const [price, setPrice] = useState('');
  const [fee, setFee] = useState(showNum(cfg?.rules.fee ?? 1));
  const [stockAccount, setStockAccount] = useState('');
  const [gross, setGross] = useState(Number(paidGross) > 0 ? showNum(Number(paidGross)) : '');
  const [taxForeign, setTaxForeign] = useState('');
  const [taxSpain, setTaxSpain] = useState('');
  const [target, setTarget] = useState('');
  const [amount, setAmount] = useState('');
  const [fromCash, setFromCash] = useState(false);
  const [chosenApplied, setApplied] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);

  // Data may still be loading on the first render, so defaults are worked out here and not in the state.
  const targets = withItems.flatMap((a) => a.items.map((i) => ({ key: `${a.id}/${i.name}`, account: a, item: i.name })));
  const goal = targets.find((t) => t.key === target) ?? targets[0];
  const accountId = type === 'aportacio' ? goal?.account.id ?? '' : stockAccount || (type === 'dividend' && preset && accountHolding(data.purchases, preset)) || stockAccounts[0]?.id || DEFAULT_ACCOUNT;
  const account = data.accounts.find((a) => a.id === accountId);
  const options = [...new Map((type === 'venda' ? data.owned : data.purchases).filter((p) => (p.accountId ?? DEFAULT_ACCOUNT) === accountId).map((p) => [p.ticker, p.company]))];
  const tk = type === 'compra' ? ticker : options.some(([t]) => t === ticker) ? ticker : options[0]?.[0] ?? '';
  const name = type === 'compra' ? company.trim() : options.find(([t]) => t === tk)?.[1] ?? '';
  const max = type === 'venda' && tk ? sellable(data.purchases, data.movements, tk, accountId, date) : 0;
  // Figures of the account newer than the movement most likely include it already.
  const before = !!account && date < account.asOf;
  const applied = chosenApplied ?? !before;

  const n = { shares: parseNum(shares), price: parseNum(price), fee: parseNum(fee), gross: parseNum(gross), foreign: taxForeign ? parseNum(taxForeign) : 0, spain: taxSpain ? parseNum(taxSpain) : 0, amount: parseNum(amount) };
  const base = { id: 'draft', date, accountId, applied, ...(note.trim() && { note: note.trim() }) };
  const draft = type === 'compra' ? null : Movement.safeParse(
    type === 'venda' ? { ...base, type, ticker: tk, company: name, shares: n.shares, price: n.price, fee: n.fee }
      : type === 'dividend' ? { ...base, type, ticker: tk, company: name, gross: n.gross, taxForeign: n.foreign, taxSpain: n.spain }
        : { ...base, type, item: goal?.item, amount: n.amount, fromCash });
  const move = draft?.success ? draft.data : null;
  const cost = n.shares * n.price + n.fee;
  const tranche = pending.find((t) => t.id === planId);
  const preview = move && isSale(move) && n.shares <= max + 1e-6 ? matchSales(data.purchases, [...data.movements, move]).realized.find((r) => r.sale.id === 'draft') : undefined;
  const cashAfter = type === 'compra' ? (account && Number.isFinite(cost) ? account.cash - cost : null) : account && move && applied && cashChange(move) !== 0 ? account.cash + cashChange(move) : null;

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
  const rand = () => Math.random().toString(36).slice(2, 10);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setDone('');
    const write = async () => {
      if (type === 'compra') {
        const ok = Purchase.safeParse({ id: `p-${ticker.toLowerCase()}-${rand()}`, date, ticker, company: name, shares: n.shares, price: n.price, fee: n.fee, accountId, ...(planId && { planId }), ...(note.trim() && { note: note.trim() }) });
        if (!ok.success) return setError("Revisa les dades: calen el ticker, l'empresa, les accions i el preu (més grans que 0) i una data vàlida.");
        const r = applyPurchase(data.accounts, data.plan, ok.data);
        await put('purchases', [ok.data]);
        await put('accounts', [r.account]);
        if (r.tranche) await put('plan', [r.tranche]);
        setDone(`Compra registrada: ${showShares(ok.data.shares)} accions ${de(ok.data.company)} per ${eur(r.cost)}. Efectiu restant a ${r.account.name}: ${eur(r.cashAfter)}.${r.cashAfter < 0 ? " És negatiu: revisa l'efectiu real del compte." : ''}`);
      } else {
        if (type === 'venda' && n.shares > max + 1e-6) return setError(max > 0 ? `El ${dmy(date)} només en podies vendre ${showShares(max)}.` : `El ${dmy(date)} no en tenies cap per vendre.`);
        if (type === 'dividend' && n.foreign + n.spain > n.gross) return setError('Les retencions no poden superar el dividend brut.');
        if (!move) return setError('Revisa les dades: els imports han de ser més grans que 0 i la data, vàlida.');
        const m = { ...move, id: `${{ venda: 'v', dividend: 'd', aportacio: 'a' }[type]}-${rand()}` };
        const r = applyMovement(data.accounts, data.purchases, data.movements, m);
        await put('movements', [m]);
        if (r.account) await put('accounts', [r.account]);
        setDone(`${type === 'venda' ? 'Venda registrada' : type === 'dividend' ? 'Dividend registrat' : 'Aportació registrada'}. ${r.account ? (cashChange(m) ? `Efectiu a ${r.account.name}: ${eur(r.cashAfter)}.` : `${m.type === 'aportacio' ? m.item : ''} ara val ${eur(r.account.items.find((i) => m.type === 'aportacio' && i.name === m.item)?.value ?? 0)}.`) : 'Les dades del compte no han canviat.'}`);
      }
      setPlanId(''); setShares(''); setPrice(''); setNote(''); setGross(''); setTaxForeign(''); setTaxSpain(''); setAmount(''); setApplied(null);
    };
    setSaving(true);
    try { await write(); } catch (err) {
      const code = (err as { code?: string })?.code;
      setError(code === '23514' ? "La base de dades encara no accepta aquest tipus de moviment: falta executar 0004_open_kinds.sql a l'editor SQL de Supabase."
        : err instanceof Error && err.message.startsWith('Unknown') ? 'El compte, el fons o el tram ja no existeixen.' : "No s'ha pogut desar. Comprova la connexió.");
    } finally { setSaving(false); }
  };

  const num = (label: string, value: string, set: (v: string) => void, opts: { hint?: string; optional?: boolean } = {}) => (
    <label className="field">{label}<input inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} required={!opts.optional} placeholder={opts.optional ? '0' : undefined} />{opts.hint && <small>{opts.hint}</small>}</label>
  );
  const day = <label className="field">Data<input type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} required /></label>;
  const companySelect = <label className="field">Empresa<select value={tk} onChange={(e) => { setTicker(e.target.value); setShares(''); }}>{options.map(([t, c]) => <option key={t} value={t}>{c}</option>)}</select></label>;
  const nothing = type === 'aportacio' ? !targets.length : type !== 'compra' && !options.length;

  return (
    <>
      <TopBar back={{ to: '#/moviments', label: 'Moviments' }} title="Nou moviment" />
      <nav className="periods types" aria-label="Tipus de moviment">
        {(Object.keys(TYPES) as Type[]).map((t) => <a key={t} href={`#/nou/${t}${tk && t !== 'aportacio' ? `/${encodeURIComponent(tk)}` : ''}`} aria-current={t === type ? 'page' : undefined}>{TYPES[t]}</a>)}
      </nav>
      <form className="section form" onSubmit={submit} aria-label={TYPES[type]}>
        {nothing ? <p className="muted">{type === 'aportacio' ? 'Cap compte té fons ni productes a dins.' : type === 'venda' ? 'No tens cap acció en aquest compte.' : "Encara no hi ha cap empresa a l'historial de compres."}</p> : (
          <>
            {type === 'compra' && (
              <>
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
              </>
            )}
            {type === 'venda' && companySelect}
            {(type === 'compra' || type === 'venda') && (
              <>
                <div className="grid2">
                  {num('Accions', shares, setShares, type === 'compra' ? { hint: 'Admet fraccions: 2,691065' } : {})}
                  {num('Preu per acció (€)', price, setPrice)}
                </div>
                {type === 'venda' && <div className="sell-max"><span className="detail">{max > 0 ? `En pots vendre ${showShares(max)}.` : `El ${dmy(date)} no en tenies cap.`}</span>{max > 0 && <button type="button" className="accent" onClick={() => setShares(showNum(max))}>Totes</button>}</div>}
                <div className="grid2">{num('Comissió (€)', fee, setFee)}{day}</div>
              </>
            )}
            {type === 'dividend' && (
              <>
                {companySelect}
                <div className="grid2">{num('Dividend brut (€)', gross, setGross, paidGross ? { hint: "Calculat per l'app: revisa'l amb el broker" } : {})}{day}</div>
                <div className="grid2">{num('Retingut a fora (€)', taxForeign, setTaxForeign, { optional: true, hint: "Al país de l'empresa" })}{num('Retingut aquí (€)', taxSpain, setTaxSpain, { optional: true, hint: 'A Espanya' })}</div>
              </>
            )}
            {type === 'aportacio' && (
              <>
                <label className="field">On<select value={goal?.key} onChange={(e) => setTarget(e.target.value)}>{targets.map((t) => <option key={t.key} value={t.key}>{t.item}</option>)}</select></label>
                <div className="grid2">{num('Import (€)', amount, setAmount)}{day}</div>
                <label className="field">D'on surten els diners<select value={fromCash ? 'cash' : 'bank'} onChange={(e) => setFromCash(e.target.value === 'cash')}><option value="bank">Del banc</option><option value="cash">De l'efectiu del compte ({eur(account?.cash ?? 0)})</option></select></label>
              </>
            )}
            {type !== 'aportacio' && stockAccounts.length > 1 && (
              <label className="field">Compte<select value={accountId} onChange={(e) => setStockAccount(e.target.value)}>{stockAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            )}
            <label className="field">Nota (opcional)<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
            {type !== 'compra' && account && (
              <label className="check"><input type="checkbox" checked={applied} onChange={(e) => setApplied(e.target.checked)} />
                <span>{type === 'aportacio' ? 'Suma-la al valor del fons' : "Suma-ho a l'efectiu del compte"}<small>{applied ? `Les dades del compte són del ${dmy(account.asOf)}.` : `No canviarà res del compte: les dades són del ${dmy(account.asOf)} i ja ho inclouen.`}</small></span></label>
            )}

            <div>
              {type === 'compra' && Number.isFinite(cost) && <div className="summary-line"><span>Total pagat</span><b>{eur(cost)}</b></div>}
              {type !== 'compra' && type !== 'aportacio' && move && <div className="summary-line"><span>{type === 'venda' ? 'Cobrat' : 'Net'}</span><b>{eur(cashChange(move))}</b></div>}
              {preview && <Lots r={preview} />}
              {cashAfter !== null && account && <div className="summary-line"><span>Efectiu després a {account.name}</span><b className={cashAfter < 0 ? 'loss' : ''}>{eur(cashAfter)}</b></div>}
              {type === 'compra' && tranche && Math.abs(cost - tranche.amount) > Math.max(5, tranche.amount * 0.05) && <p className="detail">El tram preveia {eur(tranche.amount)} i aquesta compra és de {eur(cost)}.</p>}
            </div>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {done && <p className="ok" role="status">{done} <a href="#/moviments">Veure els moviments</a></p>}
        {!nothing && <button className="btn primary" disabled={saving}>{saving ? 'Desant…' : BUTTON[type]}</button>}
      </form>
      <p className="disclaimer">Només anota el que ja has fet al teu broker: l'app no compra ni ven res.</p>
    </>
  );
}
