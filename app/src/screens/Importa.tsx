import { useMemo, useRef, useState } from 'react';
import { guessColumns, parseCsv, planImport, readRows, type CsvField, type CsvMap, type Issue, type Symbols } from '@inversions/shared';
import { todayLocal, type Data } from '../data';
import { saveError } from '../NoteDialog';
import { Card, TopBar } from '../ui';
import { dmy, eur, shares } from '../format';
import type { Put } from './Moviments';

const FIELDS: [CsvField, string][] = [['date', 'Data'], ['type', 'Tipus (compra, venda, dividend)'], ['ticker', 'Ticker o ISIN'], ['company', "Nom de l'empresa"], ['shares', 'Accions'], ['price', 'Preu per acció'], ['amount', 'Import total, o dividend brut'], ['fee', 'Comissió'], ['currency', 'Divisa'], ['taxForeign', 'Retingut a fora'], ['taxSpain', 'Retingut a Espanya']];
const WHY: Record<Issue, string> = { tipus: 'no és cap compra, venda ni dividend', data: 'la data no es pot llegir', futur: 'la data és futura', divisa: 'no és en euros', xifres: 'falten accions, preu o import', accions: 'no hi ha prou accions per vendre en aquella data', empresa: "falta l'empresa" };
const KIND = { compra: 'Compra', venda: 'Venda', dividend: 'Dividend' };
const MAX = 5_000_000;

/** Reads the CSV of any broker on the device: choose columns, name the companies, check, save. */
export function Importa({ data, put }: { data: Data; put: Put }) {
  const input = useRef<HTMLInputElement>(null);
  const stocks = data.accounts.filter((a) => a.type === 'accions');
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<CsvMap>({});
  const [accountId, setAccountId] = useState('');
  const [typed, setTyped] = useState<Symbols>({});
  const [skip, setSkip] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const account = accountId || stocks[0]?.id || '';

  const known = useMemo(() => new Map([...data.watch, ...data.purchases].map((x) => [x.ticker, x.company])), [data.watch, data.purchases]);
  const open = async (f: File) => {
    setError(''); setDone(''); setTyped({}); setSkip([]); setRows([]);
    if (f.size > MAX) return setError('El fitxer és massa gran: com a màxim, 5 MB.');
    const buf = await f.arrayBuffer();
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); } // older Excel files
    const all = parseCsv(text);
    // Some brokers put a title before the header: start at the row with most recognised columns.
    const scores = all.slice(0, 15).map((r) => Object.keys(guessColumns(r)).length), at = scores.indexOf(Math.max(...scores));
    if (all.length < 2 || !(scores[at]! > 1)) return setError("No s'hi ha trobat cap taula. Ha de ser un fitxer CSV amb els noms de les columnes a dalt.");
    setRows(all.slice(at)); setMap(guessColumns(all[at]!));
  };

  const header = rows[0] ?? [];
  const drafts = useMemo(() => (rows.length ? readRows(rows.slice(1), map, todayLocal()) : []), [rows, map]);
  const companies = [...new Map(drafts.filter((d) => !d.issue).map((d) => [d.id, d])).values()];
  const same = (a: string, b: string) => a.toLowerCase().split(/\W+/)[0] === b.toLowerCase().split(/\W+/)[0];
  const isin = (id: string) => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(id);
  const symbolOf = (id: string, company: string) => typed[id] ?? (known.has(id) ? { ticker: id, company: known.get(id)! }
    : (() => { const k = [...known].find(([, c]) => same(c, company)); return k ? { ticker: k[0], company: k[1] } : { ticker: isin(id) || id.length > 12 ? '' : id, company }; })());
  const symbols: Symbols = Object.fromEntries(companies.filter((c) => !skip.includes(c.id)).map((c) => [c.id, symbolOf(c.id, c.company)]));
  const plan = planImport(drafts, symbols, account, data, () => `c-${crypto.randomUUID().slice(0, 12)}`);
  const missing = Object.values(symbols).filter((s) => !s.ticker).length, total = plan.purchases.length + plan.movements.length;
  const need = (['date', 'shares'] as const).filter((f) => map[f] === undefined).length > 0 || (map.ticker === undefined && map.company === undefined) || (map.price === undefined && map.amount === undefined);

  const save = async () => {
    setBusy(true); setError('');
    try {
      if (plan.purchases.length) await put('purchases', plan.purchases);
      if (plan.movements.length) await put('movements', plan.movements);
      setDone(`${total === 1 ? "S'ha importat un moviment" : `S'han importat ${total} moviments`}. L'efectiu del compte no ha canviat.`); setRows([]);
    } catch (e) { setError(`${saveError(e)} Pots tornar-ho a provar: el que ja s'ha desat no es repetirà.`); } finally { setBusy(false); }
  };
  const preview = [...plan.purchases.map((p) => ({ ...p, type: 'compra' as const })), ...plan.movements].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <TopBar back={{ to: '#/moviments', label: 'Moviments' }} title="Importar un CSV" />
      <Card title="Fitxer del broker" note="El fitxer es llegeix en aquest dispositiu i no s'envia enlloc. Només es desen els moviments que confirmis.">
        <p className="detail">Baixa l'historial d'operacions del teu broker en format CSV. Hi entren compres, vendes i dividends d'accions, en euros. Les aportacions als fons s'apunten a mà.</p>
        {stocks.length > 1 && <label className="field">Compte<select value={account} onChange={(e) => setAccountId(e.target.value)}>{stocks.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        {stocks.length ? <button className={rows.length ? 'btn small' : 'btn primary small'} type="button" onClick={() => input.current?.click()}>{rows.length ? 'Tria un altre fitxer' : 'Tria el fitxer'}</button> : <p className="muted">Primer cal un compte d'accions.</p>}
        <input ref={input} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = ''; }} />
        {error && <p className="error" role="alert">{error}</p>}
        {done && <p className="ok" role="status">{done} <a href="#/moviments">Veure els moviments</a></p>}
      </Card>
      {rows.length > 0 && (
        <>
          <Card title="1. Columnes" note={map.type === undefined ? 'Sense columna de tipus, totes les files es llegeixen com a compres.' : undefined}>
            <div className="grid2">{FIELDS.map(([f, label]) => (
              <label key={f} className="field">{label}<select value={map[f] ?? ''} onChange={(e) => setMap({ ...map, [f]: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">No hi és</option>{header.map((h, i) => <option key={i} value={i}>{h || `Columna ${i + 1}`}</option>)}</select></label>
            ))}</div>
            {need && <p className="error">Calen, com a mínim, la data, l'empresa, les accions i el preu o l'import.</p>}
          </Card>
          {companies.length > 0 && (
            <Card title="2. Empreses" note="Desmarca el que no siguin accions, com ara els fons. El ticker és el codi curt de la borsa, per exemple MSFT.">
              {companies.map((c) => { const s = symbolOf(c.id, c.company), on = !skip.includes(c.id); return (
                <div key={c.id} className="import-company">
                  <label className="check"><input type="checkbox" checked={on} onChange={() => setSkip(on ? [...skip, c.id] : skip.filter((x) => x !== c.id))} /><span>{c.company || c.id}<small>{c.id}</small></span></label>
                  {on && <label className="field">Ticker<input value={s.ticker} maxLength={20} autoCapitalize="characters" onChange={(e) => setTyped({ ...typed, [c.id]: { ...s, ticker: e.target.value.toUpperCase().trim() } })} /></label>}
                </div>
              ); })}
            </Card>
          )}
          <Card title="3. Revisa-ho">
            <p className="detail">{total === 1 ? 'Un moviment nou' : `${total} moviments nous`}{plan.duplicates > 0 && `, ${plan.duplicates} que ja tenies`}{plan.issues.length > 0 && `, ${plan.issues.length === 1 ? 'una fila que no es pot importar' : `${plan.issues.length} files que no es poden importar`}`}.</p>
            {missing > 0 && <p className="error">{missing === 1 ? 'Falta el ticker d\'una empresa: no s\'importarà.' : `Falta el ticker de ${missing} empreses: no s'importaran.`}</p>}
            {preview.slice(0, 8).map((m) => m.type !== 'aportacio' && <div key={m.id} className="row"><span className="row-main"><span className="name">{m.company}</span><span className="sub">{KIND[m.type]}{m.type !== 'dividend' && `, ${shares(m.shares)} × ${eur(m.price)}`}</span></span><span className="row-end"><span className="name">{eur(m.type === 'dividend' ? m.gross : m.shares * m.price)}</span><span className="sub">{dmy(m.date)}</span></span></div>)}
            {preview.length > 8 && <p className="detail">I {preview.length - 8} més.</p>}
            {plan.issues.length > 0 && <details><summary>No s'importaran</summary><ul className="rules">{plan.issues.slice(0, 50).map((i) => <li key={i.row.line}>Fila {i.row.line}: {WHY[i.issue]}.</li>)}</ul></details>}
            <p className="note">L'efectiu del compte no canviarà: revisa'l després a Comptes si cal.</p>
            <button className="btn primary" type="button" disabled={busy || !total || need} onClick={save}>{busy ? 'Desant…' : total === 1 ? 'Importa un moviment' : `Importa ${total} moviments`}</button>
          </Card>
        </>
      )}
    </>
  );
}
