import { useEffect, useRef, useState } from 'react';
import type { Data } from './data';
import { TickerAvatar } from './brand';
import { IconClose } from './icons';

const SCREENS: [string, string][] = [['Pla de compres', '#/pla'], ['Moviments', '#/moviments'], ['Rendiment i comparació amb índexs', '#/analisi/rendiment'], ['Registrar una compra', '#/nou/compra'], ['Registrar una venda', '#/nou/venda'], ['Registrar un dividend', '#/nou/dividend'], ['Registrar una aportació', '#/nou/aportacio'], ['Simular capital nou', '#/capital'], ['En seguiment', '#/seguiment'], ['Anàlisi de la cartera', '#/analisi'], ['Anàlisis d\'empreses', '#/analisis'], ['Notícies', '#/noticies'], ['Dividends', '#/analisi/dividends'], ['Dins dels fons', '#/analisi/fons'], ['Impostos', '#/analisi/impostos'], ['Etiquetes i vistes', '#/organitza'], ['Importar un CSV', '#/importa'], ['Resum de la setmana', '#/noticies/resum'], ['Comptes', '#/perfil'], ['Ajustos', '#/ajustos']];
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Search over companies (owned, followed, analysed) and screens. Opens with the header button. */
export function Cerca({ data }: { data: Data }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    const on = () => { setQ(''); ref.current?.showModal(); };
    addEventListener('open-search', on);
    return () => removeEventListener('open-search', on);
  }, []);
  const names = new Map<string, string>();
  for (const x of [...data.analyses, ...data.plan, ...data.watch, ...data.news.filter((n) => n.scope !== 'mercat'), ...data.purchases]) if (!names.has(x.ticker) || x.company !== x.ticker) names.set(x.ticker, x.company);
  const companies = [...names].filter(([t, c]) => plain(`${t} ${c}`).includes(plain(q))).sort((a, b) => a[1].localeCompare(b[1]));
  const screens = SCREENS.filter(([l]) => plain(l).includes(plain(q)));
  const found = companies.length + screens.length;
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="search" aria-label="Cerca">
      <div className="dialog-body">
        <div className="search-head"><input autoFocus type="search" aria-label="Cerca una empresa o una pantalla" placeholder="Empresa o pantalla" value={q} onChange={(e) => setQ(e.target.value)} /><button className="icon-btn" aria-label="Tanca" onClick={close}><IconClose /></button></div>
        <p className="sr-only" role="status">{q && `${found} ${found === 1 ? 'resultat' : 'resultats'}`}</p>
        <div className="search-list">
          {companies.map(([t, c]) => <a key={t} className="row" href={`#/empresa/${encodeURIComponent(t)}`} onClick={close}><TickerAvatar ticker={t} size={34} /><span className="row-main"><span className="name">{c}</span>{c !== t && <span className="sub">{t}</span>}</span></a>)}
          {screens.map(([l, href]) => <a key={href} className="row" href={href} onClick={close}><span className="name">{l}</span></a>)}
          {!companies.length && !screens.length && <p className="muted">Cap resultat per a «{q}».</p>}
        </div>
      </div>
    </dialog>
  );
}
