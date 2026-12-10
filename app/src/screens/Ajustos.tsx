import { useRef, useState } from 'react';
import { kinds, makeBackup, parseBackup, type Entity, type Kind } from '@inversions/shared';
import { todayLocal, type Data } from '../data';
import { BackBar } from '../BackBar';
import { getKey, refreshPrices, setKey } from '../quotes';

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
      <BackBar to="#/perfil" label="Perfil" title="Ajustos" />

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
