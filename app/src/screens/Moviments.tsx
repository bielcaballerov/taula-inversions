import { useEffect, useRef, useState } from 'react';
import { dividendNet, isDividend, isSale, matchSales, monthlyFlow, purchaseCost, saleProceeds, undoMovement, undoPurchase, type Entity, type Kind, type Movement, type Purchase, type Realized } from '@inversions/shared';
import type { Data } from '../data';
import { TickerAvatar, TypeAvatar } from '../brand';
import { Flux } from '../Flux';
import { IconClose } from '../icons';
import { Badge, Card, Select, Tile, TopBar } from '../ui';
import { dayMonth, dmy, eur, MONTH_NAMES, pct, shares, signedEur, tone } from '../format';
import { CarteraTabs } from './Cartera';

export type Put = <K extends Kind>(kind: K, items: Entity[K][]) => Promise<void>;
type Entry = (Purchase & { type: 'compra' }) | Movement;

const KINDS: [string, string][] = [['', 'Tots'], ['compra', 'Compres'], ['venda', 'Vendes'], ['dividend', 'Dividends'], ['aportacio', 'Aportacions']];
const ONE = { compra: 'Compra', venda: 'Venda', dividend: 'Dividend', aportacio: 'Aportació' } as const;
const amount = (e: Entry) => (e.type === 'compra' ? -purchaseCost(e) : isSale(e) ? saleProceeds(e) : isDividend(e) ? dividendNet(e) : -e.amount);

export function Moviments({ data, today, put, remove }: { data: Data; today: string; put: Put; remove: (k: Kind, keys: string[]) => Promise<void> }) {
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<Entry | null>(null);
  const { realized } = matchSales(data.purchases, data.movements);
  const gain = realized.reduce((s, r) => s + r.gain, 0), cost = realized.reduce((s, r) => s + r.cost, 0);
  const dividends = data.movements.filter(isDividend), contributions = data.movements.filter((m) => m.type === 'aportacio');
  const flow = monthlyFlow(data.purchases, data.movements, today);
  const all: Entry[] = [...data.purchases.map((p) => ({ ...p, type: 'compra' as const })), ...data.movements].sort((a, b) => b.date.localeCompare(a.date));
  const list = all.filter((e) => !kind || e.type === kind);
  const months = [...new Set(list.map((e) => e.date.slice(0, 7)))];
  return (
    <>
      <TopBar title="Cartera" />
      <CarteraTabs current="#/moviments" />
      <a className="btn small" href="#/importa">Importar un CSV</a>
      <dl className="tiles four">
        <Tile label="Guany realitzat" value={realized.length ? signedEur(gain) : 'Cap venda'} tone={realized.length ? tone(gain) : ''} badge={cost > 0 ? (gain / cost) * 100 : null} />
        <Tile label="Dividends nets" value={dividends.length ? eur(dividends.reduce((s, d) => s + dividendNet(d), 0)) : 'Cap'} />
        <Tile label="Comprat en accions" value={eur(data.purchases.reduce((s, p) => s + purchaseCost(p), 0))} />
        <Tile label="Aportat, registrat" value={contributions.length ? eur(contributions.reduce((s, m) => s + m.amount, 0)) : 'Res'} />
      </dl>
      <div className="split">
        <div className="stack">
          {flow.length > 0 && <Card title="Flux de diners" note="A dalt, el que hi has posat (compres amb comissió i aportacions). A baix, el que has recuperat (vendes menys comissió i dividends nets)."><Flux months={flow} /></Card>}
          {realized.length > 0 && (
            <Card title="Vendes" note="Primer compten com a venudes les accions més antigues (FIFO), amb les comissions incloses. És un càlcul informatiu: comprova-ho a la declaració de la renda.">
              {[...realized].reverse().map((r) => <div key={r.sale.id} className="row"><TickerAvatar ticker={r.sale.ticker} /><span className="row-main"><span className="name">{r.sale.company}</span><span className="sub">Cost {eur(r.cost)}, cobrat {eur(r.proceeds)}</span></span><span className="row-end"><span className={`name ${tone(r.gain)}`}>{signedEur(r.gain)}</span>{r.pct !== null && <Badge v={r.pct} />}</span></div>)}
            </Card>
          )}
        </div>
        <Card title="Historial" aside={<Select small label="Tipus de moviment" value={kind} onChange={setKind} options={KINDS} />}>
          {list.length === 0 && <p className="muted">{all.length ? "No n'hi ha cap d'aquest tipus." : 'Encara no hi ha cap moviment. Registra el primer amb el botó +.'}</p>}
          {months.map((k) => (
            <div key={k} className="month">
              <div className="month-head"><h3>{MONTH_NAMES[Number(k.slice(5)) - 1]} {k.slice(0, 4)}</h3></div>
              {list.filter((e) => e.date.startsWith(k)).map((e) => <EntryRow key={e.type + e.id} e={e} data={data} onOpen={() => setOpen(e)} />)}
            </div>
          ))}
        </Card>
      </div>
      {open && <EntryDialog e={open} data={data} realized={realized.find((r) => r.sale.id === open.id)} put={put} remove={remove} onClose={() => setOpen(null)} />}
    </>
  );
}

const title = (e: Entry) => (e.type === 'aportacio' ? e.item : e.company);

function EntryRow({ e, data, onOpen }: { e: Entry; data: Data; onOpen: () => void }) {
  return (
    <button className="row" onClick={onOpen}>
      {e.type === 'aportacio' ? <TypeAvatar type={data.accounts.find((a) => a.id === e.accountId)?.type ?? 'fons'} size={40} /> : <TickerAvatar ticker={e.ticker} />}
      <span className="row-main"><span className="name">{title(e)}</span><span className="sub">{ONE[e.type]}{e.type === 'compra' || e.type === 'venda' ? `, ${shares(e.shares)} × ${eur(e.price)}` : ''}</span></span>
      <span className="row-end"><span className="name">{signedEur(amount(e))}</span><span className="sub">{dayMonth(e.date)}</span></span>
    </button>
  );
}

function EntryDialog({ e, data, realized, put, remove, onClose }: { e: Entry; data: Data; realized?: Realized; put: Put; remove: (k: Kind, keys: string[]) => Promise<void>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const account = data.accounts.find((a) => a.id === (e.accountId ?? 'tr'));
  const tranche = e.type === 'compra' && data.plan.find((t) => t.id === e.planId);

  const lines: [string, string][] = [['Data', dmy(e.date)]];
  if (e.type === 'compra' || e.type === 'venda') lines.push(['Accions', shares(e.shares)], ['Preu per acció', eur(e.price)], ['Comissió', eur(e.fee)], [e.type === 'compra' ? 'Total pagat' : 'Cobrat', eur(Math.abs(amount(e)))]);
  if (e.type === 'dividend') lines.push(['Brut', eur(e.gross)], ["Retingut a fora", eur(e.taxForeign)], ['Retingut a Espanya', eur(e.taxSpain)], ['Net', eur(dividendNet(e))]);
  if (e.type === 'aportacio') lines.push(['Import', eur(e.amount)], ['Surt de', e.fromCash ? "L'efectiu del compte" : 'El banc']);
  if (account) lines.push(['Compte', account.name]);
  if (tranche) lines.push(['Tram', tranche.tranche]);

  const changes = e.applied !== false;
  const erase = async () => {
    setBusy(true); setError('');
    try {
      if (e.type === 'compra') {
        const u = undoPurchase(data.accounts, data.plan, data.purchases, data.movements, e);
        await remove('purchases', [e.id]);
        if (u.account) await put('accounts', [u.account]);
        if (u.tranche) await put('plan', [u.tranche]);
      } else {
        const acc = undoMovement(data.accounts, e);
        await remove('movements', [e.id]);
        if (acc) await put('accounts', [acc]);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message.includes('were sold') ? "Has venut accions d'aquesta compra: esborra abans la venda." : "No s'ha pogut esborrar. Comprova la connexió.");
      setBusy(false); setSure(false);
    }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="m-title">
      <div className="dialog-body">
        <div className="dialog-head"><h2 id="m-title">{ONE[e.type]}, {title(e)}</h2><button type="button" className="icon-btn" aria-label="Tanca" onClick={onClose}><IconClose /></button></div>
        <dl>{lines.map(([k, v]) => <div key={k} className="summary-line"><dt>{k}</dt><dd><b>{v}</b></dd></div>)}</dl>
        {realized && <Lots r={realized} />}
        {e.note && <p className="detail">{e.note}</p>}
        {sure && <p className="detail" role="status">{!changes ? "S'esborrarà de l'historial. Les dades del compte no canvien, perquè ja l'incloïen."
          : e.type === 'compra' ? `Es tornaran ${eur(purchaseCost(e))} a l'efectiu${tranche ? ' i el tram tornarà a estar pendent' : ''}.`
            : e.type === 'aportacio' ? `Es restaran ${eur(e.amount)} del valor i del que hi has posat${e.fromCash ? ", i tornaran a l'efectiu" : ''}.` : `Es restaran ${eur(amount(e))} de l'efectiu.`}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={sure ? () => setSure(false) : onClose}>{sure ? 'No' : 'Tanca'}</button>
          <button type="button" className={sure ? 'btn danger' : 'btn'} disabled={busy} onClick={sure ? erase : () => setSure(true)}>{busy ? 'Esborrant…' : sure ? 'Sí, esborra-ho' : 'Esborra'}</button>
        </div>
      </div>
    </dialog>
  );
}

/** Which purchases a sale uses up, and the gain. */
export const Lots = ({ r }: { r: Realized }) => (
  <div>
    {r.lots.map((l) => <div key={l.purchase.id} className="summary-line"><span>{shares(l.shares)} de la compra del {dmy(l.purchase.date)}</span><b>cost {eur(l.cost)}</b></div>)}
    <div className="summary-line"><span>{r.gain >= 0 ? 'Guany' : 'Pèrdua'}</span><b className={tone(r.gain)}>{signedEur(r.gain)}{r.pct !== null && ` (${pct(r.pct)})`}</b></div>
  </div>
);
