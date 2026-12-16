import { useEffect, useRef, useState } from 'react';
import { kinds, makeBackup, parseBackup, stockCap, type Entity, type Kind } from '@inversions/shared';
import { DEMO, supabase, todayLocal, type Data } from '../data';
import { bioName, lockEnabled, passkeyError, passkeysSupported, setLockEnabled, verifyOnDevice } from '../faceid';
import { dmy, parseNum, showNum } from '../format';
import { TopBar } from '../ui';
import { getKey, refreshPrices, setKey } from '../quotes';
import { getPayoutsKey, neededPayouts, refreshPayouts, setPayoutsKey } from '../payouts';
import { getClosesKey, neededCloses, refreshCloses, setClosesKey } from '../closes';

type Put = <K extends Kind>(kind: K, items: Entity[K][]) => Promise<void>;
type Msg = { ok: boolean; text: string } | null;

export function Ajustos({ data, put }: { data: Data; put: Put }) {
  const [key, setKeyInput] = useState(getKey);
  const [saved, setSaved] = useState(!!getKey());
  const [busy, setBusy] = useState(false);
  const [priceMsg, setPriceMsg] = useState<Msg>(null);
  const [backupMsg, setBackupMsg] = useState<Msg>(null);
  const file = useRef<HTMLInputElement>(null);

  const save = () => { setKey(key.trim()); setSaved(!!key.trim()); setPriceMsg(key.trim() ? { ok: true, text: 'Clau desada en aquest dispositiu.' } : null); };
  const forget = () => { setKey(''); setKeyInput(''); setSaved(false); setPriceMsg({ ok: true, text: "Clau esborrada d'aquest dispositiu." }); };
  const update = async () => {
    setBusy(true); setPriceMsg(null);
    const r = await refreshPrices(data, put, getKey());
    setPriceMsg({ ok: r.ok, text: r.message });
    setBusy(false);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(makeBackup(data, new Date().toISOString()), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `inversions-${todayLocal()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (f: File) => {
    setBackupMsg(null);
    const r = parseBackup(await f.text());
    if (file.current) file.current.value = '';
    if (!r.ok) return setBackupMsg({ ok: false, text: `No s'ha importat res. ${r.error}` });
    if (!confirm(`Importar ${r.count} registres? Els que tinguin el mateix identificador se substituiran. La resta de dades no s'esborra.`)) return;
    setBusy(true);
    try {
      for (const k of kinds) { const list = r.data[k]; if (list?.length) await put(k, list as Entity[typeof k][]); }
      setBackupMsg({ ok: true, text: `Importats ${r.count} registres.` });
    } catch {
      setBackupMsg({ ok: false, text: "La importació s'ha aturat a mitges per un error de connexió. Torna-la a fer: és segur repetir-la." });
    } finally { setBusy(false); }
  };

  return (
    <>
      <TopBar back={{ to: '#/perfil', label: 'Compte' }} title="Ajustos" />

      <Sostre data={data} put={put} />

      <FaceId />

      <section className="section form" aria-labelledby="h-prices">
        <div className="section-head"><h2 id="h-prices">Preus sense Claude</h2></div>
        <p className="detail">
          Amb una clau gratuïta de <a href="https://finnhub.io/register" target="_blank" rel="noopener noreferrer">Finnhub</a>, l'app actualitza els preus de les
          accions dels EUA mentre la tens oberta: cada minut quan la borsa americana és oberta (de 15:30 a 22:00, hora d'aquí) i, si no, en obrir-la i els passa a euros amb el tipus de canvi del BCE. Els fons i el bitcoin continuen sent a mà.
        </p>
        <p className="note">La clau es guarda només en aquest dispositiu. No va a Supabase ni a cap servidor nostre, i es manté encara que tanquis la sessió. Per treure-la, fes servir «Esborra la clau».</p>
        <label className="field">Clau de Finnhub
          <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => { setKeyInput(e.target.value); setSaved(false); }} />
        </label>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn primary" type="button" onClick={save} disabled={saved || !key.trim()}>Desa la clau</button>
          <button className="btn" type="button" onClick={update} disabled={!saved || busy}>{busy ? 'Actualitzant…' : 'Actualitza els preus ara'}</button>
          {saved && <button className="btn" type="button" onClick={forget}>Esborra la clau</button>}
        </div>
        {priceMsg && <p className={priceMsg.ok ? 'ok' : 'error'} role="status">{priceMsg.text}</p>}
      </section>

      <Historic data={data} put={put} />

      <DividendKey data={data} put={put} />

      <section className="section form" aria-labelledby="h-backup">
        <div className="section-head"><h2 id="h-backup">Còpia de seguretat</h2></div>
        <p className="detail">Descarrega totes les dades en un fitxer JSON, o recupera-les d'una còpia. Abans d'importar, l'app revisa tot el fitxer: si una sola fila no és vàlida, no s'importa res.</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn" type="button" onClick={exportJson}>Exporta en JSON</button>
          <button className="btn" type="button" onClick={() => file.current?.click()} disabled={busy}>Importa un JSON</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
        </div>
        {backupMsg && <p className={backupMsg.ok ? 'ok' : 'error'} role="status">{backupMsg.text}</p>}
      </section>
    </>
  );
}

function Historic({ data, put }: { data: Data; put: Put }) {
  const [key, setKeyInput] = useState(getClosesKey);
  const [saved, setSaved] = useState(!!getClosesKey());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    const r = await refreshCloses(data, put);
    setMsg({ ok: r.ok, text: r.message });
    setBusy(false);
  };
  const save = async () => { setClosesKey(key.trim()); setSaved(true); await run(); };
  const left = neededCloses(data, todayLocal()).length;
  const last = data.closes.map((c) => c.fetched).sort().at(-1);
  return (
    <section className="section form" aria-labelledby="h-closes">
      <div className="section-head"><h2 id="h-closes">Historial de preus i índexs</h2></div>
      <p className="detail">
        Amb una clau gratuïta de <a href="https://twelvedata.com/pricing" target="_blank" rel="noopener noreferrer">Twelve Data</a> (pla Basic), l'app descarrega dos anys de tancaments de les teves empreses dels EUA,
        del MSCI World i de l'S&P 500, i els passa a euros amb el canvi del BCE de cada dia. S'actualitza sol un cop al dia. El pla gratuït és per a ús personal: no comparteixis aquestes dades.
      </p>
      <p className="note">La clau es guarda només en aquest dispositiu. Els preus es desen a la teva base de dades i els veus a tots els dispositius.</p>
      <label className="field">Clau de Twelve Data
        <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => { setKeyInput(e.target.value); setSaved(false); }} />
      </label>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {!saved && <button className="btn primary" type="button" onClick={save} disabled={busy || !key.trim()}>{busy ? 'Descarregant…' : 'Desa la clau i descarrega'}</button>}
        {saved && <button className="btn" type="button" onClick={run} disabled={busy || left === 0}>{busy ? 'Descarregant…' : left ? "Descarrega'ls ara" : 'Al dia'}</button>}
        {saved && <button className="btn" type="button" onClick={() => { setClosesKey(''); setKeyInput(''); setSaved(false); setMsg({ ok: true, text: "Clau esborrada d'aquest dispositiu." }); }}>Esborra la clau</button>}
      </div>
      {last && <p className="detail">Hi ha historial de {data.closes.length} {data.closes.length === 1 ? 'valor' : 'valors'}. Última descàrrega: {dmy(last)}.</p>}
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
    </section>
  );
}

function DividendKey({ data, put }: { data: Data; put: Put }) {
  const [key, setKeyInput] = useState(getPayoutsKey);
  const [saved, setSaved] = useState(!!getPayoutsKey());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    const r = await refreshPayouts(data, put);
    setMsg({ ok: r.ok, text: r.message });
    setBusy(false);
  };
  const save = async () => { setPayoutsKey(key.trim()); setSaved(true); await run(); };
  const left = neededPayouts(data, todayLocal()).length;
  const last = data.dividends.map((d) => d.fetched).sort().at(-1);
  return (
    <section className="section form" aria-labelledby="h-dividends">
      <div className="section-head"><h2 id="h-dividends">Dividends de les empreses</h2></div>
      <p className="detail">
        Amb una clau gratuïta d'<a href="https://www.alphavantage.co/support/#api-key" target="_blank" rel="noopener noreferrer">Alpha Vantage</a>, l'app descarrega els dividends pagats i anunciats de les teves empreses dels EUA
        i de les que segueixes. Consulta cada empresa un cop per setmana. El pla gratuït és per a ús personal i permet 25 consultes al dia.
      </p>
      <p className="note">La clau es guarda només en aquest dispositiu. Els dividends es desen a la teva base de dades i els veus a tots els dispositius.</p>
      <label className="field">Clau d'Alpha Vantage
        <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => { setKeyInput(e.target.value); setSaved(false); }} />
      </label>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {!saved && <button className="btn primary" type="button" onClick={save} disabled={busy || !key.trim()}>{busy ? 'Descarregant…' : 'Desa la clau i descarrega'}</button>}
        {saved && <button className="btn" type="button" onClick={run} disabled={busy || left === 0}>{busy ? 'Descarregant…' : left ? "Descarrega'ls ara" : 'Al dia'}</button>}
        {saved && <button className="btn" type="button" onClick={() => { setPayoutsKey(''); setKeyInput(''); setSaved(false); setMsg({ ok: true, text: "Clau esborrada d'aquest dispositiu." }); }}>Esborra la clau</button>}
      </div>
      {last && <p className="detail">{data.dividends.length === 1 ? 'Hi ha una empresa consultada' : `Hi ha ${data.dividends.length} empreses consultades`}. Última descàrrega: {dmy(last)}.</p>}
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
    </section>
  );
}

function Sostre({ data, put }: { data: Data; put: <K extends Kind>(kind: K, items: Entity[K][]) => Promise<void> }) {
  const cfg = data.config[0];
  const [text, setText] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  if (!cfg) return null;
  const n = parseNum(text ?? '');
  const save = async () => {
    try { await put('config', [{ ...cfg, rules: { ...cfg.rules, stockCapEur: n } }]); setText(null); setMsg({ ok: true, text: 'Sostre desat.' }); }
    catch { setMsg({ ok: false, text: "No s'ha pogut desar. Comprova la connexió." }); }
  };
  return (
    <section className="section form" aria-labelledby="h-cap">
      <div className="section-head"><h2 id="h-cap">Sostre d'accions</h2></div>
      <label className="field">Màxim de diners que vols posar en accions, en euros
        <input inputMode="decimal" value={text ?? showNum(stockCap(cfg))} onChange={(e) => { setText(e.target.value); setMsg(null); }} />
      </label>
      <button className="btn primary" type="button" style={{ alignSelf: 'flex-start' }} onClick={save} disabled={text === null || !(n > 0)}>Desa el sostre</button>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
    </section>
  );
}

type Passkey = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };

function FaceId() {
  const bio = bioName();
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [lock, setLock] = useState(lockEnabled);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const load = async () => {
    const { data, error } = await supabase!.auth.passkey.list();
    // Only "passkeys are off in Supabase" is worth saying here; other list errors just mean no list.
    if (error) { setKeys([]); if ((error as { code?: string }).code === 'passkey_disabled') setMsg({ ok: false, text: passkeyError(error)! }); }
    else setKeys(data ?? []);
  };
  useEffect(() => { if (supabase && !DEMO) void load(); }, []);

  if (!passkeysSupported()) {
    return (
      <section className="section form" aria-labelledby="h-faceid">
        <div className="section-head"><h2 id="h-faceid">Face ID</h2></div>
        <p className="detail">Aquest navegador no admet passkeys. Obre l'app des de Safari o Chrome a l'adreça publicada.</p>
      </section>
    );
  }

  const add = async () => {
    setBusy(true); setMsg(null);
    const { error } = await supabase!.auth.registerPasskey();
    const m = error ? passkeyError(error) : null;
    if (m) setMsg({ ok: false, text: m });
    else if (!error) { setMsg({ ok: true, text: `${bio} activat. Ja pots entrar sense contrasenya.` }); await load(); }
    setBusy(false);
  };
  const remove = async (k: Passkey) => {
    if (!confirm('Treure aquesta passkey? Els dispositius que la facin servir hauran de tornar a entrar amb la contrasenya.')) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase!.auth.passkey.delete({ passkeyId: k.id });
    setMsg(error ? { ok: false, text: "No s'ha pogut treure. Comprova la connexió." } : { ok: true, text: 'Passkey treta.' });
    await load();
    setBusy(false);
  };
  const toggleLock = async (on: boolean) => {
    setMsg(null);
    if (on && !(await verifyOnDevice())) {
      return setMsg({ ok: false, text: `No s'ha pogut confirmar amb ${bio}. El bloqueig continua desactivat.` });
    }
    setLockEnabled(on); setLock(on);
  };

  return (
    <section className="section form" aria-labelledby="h-faceid">
      <div className="section-head"><h2 id="h-faceid">{bio === 'la passkey' ? 'Passkey' : bio}</h2></div>
      <p className="detail">
        Entra amb {bio} en lloc del correu i la contrasenya. Es desa una passkey al clauer del dispositiu; amb el clauer d'iCloud, serveix també als altres dispositius Apple.
      </p>
      {keys && keys.length > 0 && (
        <div aria-label="Passkeys desades">
          {keys.map((k) => (
            <div className="row" key={k.id}>
              <div className="row-main">
                <span className="name">{k.friendly_name || 'Passkey'}</span>
                <span className="sub">Afegida el {dmy(k.created_at.slice(0, 10))}{k.last_used_at ? `, feta servir el ${dmy(k.last_used_at.slice(0, 10))}` : ''}</span>
              </div>
              <button className="link" type="button" onClick={() => remove(k)} disabled={busy}>Treu</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button className={keys?.length ? 'btn' : 'btn primary'} type="button" onClick={add} disabled={busy}>
          {keys?.length ? `Afegeix ${bio} en un altre dispositiu` : `Activa ${bio}`}
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={lock} disabled={busy || !keys?.length} onChange={(e) => toggleLock(e.target.checked)} />
        <span>
          Demana {bio} en obrir l'app en aquest dispositiu
          <small>També quan hi tornes després d'un minut en una altra app. Si falla, pots entrar amb la contrasenya.</small>
        </span>
      </label>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
    </section>
  );
}
