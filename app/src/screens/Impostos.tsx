import { useState } from 'react';
import { taxCsv, taxYears, TREATY_PCT, type TaxSale } from '@inversions/shared';
import type { Data } from '../data';
import { TickerAvatar } from '../brand';
import { Card, Select, Tile } from '../ui';
import { dmy, eur, shares, signedEur, tone } from '../format';

const Line = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => <div className="summary-line"><span>{k}</span>{strong ? <b className="big">{v}</b> : <b>{v}</b>}</div>;
const minus = (n: number) => (n > 0 ? signedEur(-n) : eur(0));

/** The year as the Spanish tax return sees it. Figures to check, never advice. Always the whole portfolio. */
export function Impostos({ data, today }: { data: Data; today: string }) {
  const years = taxYears(data.purchases, data.movements, +today.slice(0, 4));
  const [picked, setPicked] = useState(today.slice(0, 4));
  const y = years.find((x) => String(x.year) === picked) ?? years[0]!;
  const empty = !y.sales.length && !y.dividends.length;
  const deferred = y.sales.reduce((s, x) => s + x.deferred, 0);
  const watch = y.sales.filter((s) => s.watchUntil && s.watchUntil >= today && s.deferred < Math.max(0, -s.gain) + s.released - 0.005);
  const excess = y.dividends.some((d) => d.taxForeign > (d.gross * (TREATY_PCT + 0.5)) / 100);
  const accounts = new Set(data.purchases.map((p) => p.accountId ?? 'tr')).size;
  const carried = y.carry.reduce((s, c) => s + c.amount, 0);
  const companies = [...new Set(y.dividends.map((d) => d.ticker))].map((t) => { const l = y.dividends.filter((d) => d.ticker === t); const sum = (f: 'gross' | 'taxForeign' | 'taxSpain') => l.reduce((s, d) => s + d[f], 0); return { t, name: l[0]!.company, n: l.length, gross: sum('gross'), out: sum('taxForeign'), here: sum('taxSpain') }; }).sort((a, b) => b.gross - a.gross);

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', taxCsv(y)], { type: 'text/csv;charset=utf-8' }));
    a.download = `impostos-${y.year}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className="alert" role="note"><span>Càlcul informatiu amb el que tens registrat a l'app. No és assessorament fiscal ni substitueix l'esborrany de la renda: comprova-ho amb l'Agència Tributària.</span></div>
      <div className="perf-head"><Select label="Any" value={String(y.year)} onChange={setPicked} options={years.map((x) => [String(x.year), `Any ${x.year}`])} />{!empty && <button className="btn" type="button" onClick={download}>Baixa el CSV</button>}</div>
      <dl className="tiles four">
        <Tile label="Guanys i pèrdues" value={y.sales.length ? signedEur(y.gains) : 'Cap venda'} tone={y.sales.length ? tone(y.gains) : ''} />
        <Tile label="Dividends bruts" value={y.dividends.length ? eur(y.gross) : 'Cap'} />
        <Tile label="Ja t'han retingut" value={eur(y.taxForeign + y.taxSpain)} />
        <Tile label="Pèrdues per compensar" value={carried > 0 ? eur(carried) : 'Cap'} />
      </dl>
      {empty ? <Card><p className="muted">El {y.year} no hi ha cap venda ni cap dividend registrat. Tenir accions que pugen no es declara fins que les vens.</p></Card> : (
        <div className="split">
          <div className="stack">
            <Card title="Com surt el càlcul" note="Suposa que no tens cap altre ingrés de l'estalvi, com ara interessos o vendes de fons, i no aplica el mínim personal: si tens pocs ingressos, pots pagar-ne menys o res.">
              <Line k="Guanys i pèrdues de vendes" v={signedEur(y.gains)} />
              {y.offsetGains > 0 && <Line k="Pèrdues d'altres anys" v={minus(y.offsetGains)} />}
              <Line k="Dividends bruts" v={eur(y.gross)} />
              {y.offsetDividends > 0 && <Line k="Pèrdues, fins al 25 % dels dividends" v={minus(y.offsetDividends)} />}
              <Line k="Base de l'estalvi" v={eur(y.base)} strong />
              <Line k="Impost, del 19 % al 30 % per trams" v={eur(y.tax)} />
              {y.foreignCredit > 0 && <Line k="Impost ja pagat a fora" v={minus(y.foreignCredit)} />}
              {y.taxSpain > 0 && <Line k="Retingut a Espanya" v={minus(y.taxSpain)} />}
              <Line k={y.result >= 0 ? 'Resultat orientatiu, a pagar' : 'Resultat orientatiu, a tornar'} v={`≈ ${eur(Math.abs(y.result))}`} strong />
              {excess && <p className="detail">En algun dividend t'han retingut a fora més del {TREATY_PCT} %. Aquí només se'n resta el {TREATY_PCT} %, el límit habitual dels convenis: l'excés es reclama al país de l'empresa.</p>}
            </Card>
            {(deferred > 0 || watch.length > 0 || y.carry.length > 0) && (
              <Card title="Pèrdues">
                {deferred > 0 && <p className="detail"><b>{eur(deferred)} ajornats.</b> Vas tornar a comprar la mateixa empresa dins dels dos mesos d'abans o de després de vendre. Aquesta pèrdua comptarà quan venguis les accions noves.</p>}
                {watch.map((s) => <p key={s.sale.id} className="detail"><b>{s.sale.company}:</b> si en compres més fins al {dmy(s.watchUntil!)}, part de la pèrdua del {dmy(s.sale.date)} quedarà ajornada.</p>)}
                {y.carry.map((c) => <Line key={c.year} k={`Pendent del ${c.year}, fins a la renda del ${c.year + 4}`} v={eur(c.amount)} />)}
              </Card>
            )}
            <Card title="Normes que aplica">
              <ul className="rules">
                <li>Primer es venen les accions més antigues (FIFO){accounts > 1 ? ', sumant tots els comptes: per això pot no coincidir amb Moviments' : ''}. Les comissions de compra i de venda hi compten.</li>
                <li>Les pèrdues es resten dels guanys i, com a màxim, del 25 % dels dividends. El que sobra serveix els quatre anys següents.</li>
                <li>Una pèrdua s'ajorna si recompres en dos mesos. Per a empreses que no cotitzen el termini és d'un any, i l'app no ho calcula.</li>
                <li>Les vendes de fons i de bitcoin no hi són, perquè l'app no les registra. Passar diners d'un fons a un altre amb un traspàs no es declara.</li>
                <li>Val per al règim comú: Navarra i el País Basc tenen normes pròpies.</li>
              </ul>
              <p className="detail">Fonts, consultades el 16/12/2026: <a href="https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764" target="_blank" rel="noopener noreferrer">Llei de l'IRPF (BOE)</a>, <a href="https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c11-ganancias-perdidas-patrimoniales/ganancias-perdidas-patrimoniales-que-no-bi/perdidas-patrimoniales-que-no-se-tales.html" target="_blank" rel="noopener noreferrer">recompres (AEAT)</a> i <a href="https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-ayuda-presentacion/irpf-2025/8-cumplimentacion-irpf/8_1-base-imponible-general-base-ahorro/8_1_4-compensaciones-partidas-negativas-base-ahorro.html" target="_blank" rel="noopener noreferrer">compensació de pèrdues (AEAT)</a>.</p>
            </Card>
          </div>
          <div className="stack">
            {y.sales.length > 0 && <Card title="Vendes">{[...y.sales].reverse().map((s) => <SaleRow key={s.sale.id} s={s} />)}</Card>}
            {companies.length > 0 && (
              <Card title="Dividends">
                {companies.map((c) => <div key={c.t} className="row"><TickerAvatar ticker={c.t} /><span className="row-main"><span className="name">{c.name}</span><span className="sub">{c.n === 1 ? 'Un pagament' : `${c.n} pagaments`}</span><span className="sub">Retingut: {eur(c.out)} a fora, {eur(c.here)} aquí</span></span><span className="row-end"><span className="name">{eur(c.gross)}</span><span className="sub">brut</span></span></div>)}
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function SaleRow({ s }: { s: TaxSale }) {
  return (
    <div className="tax-sale">
      <div className="row"><TickerAvatar ticker={s.sale.ticker} /><span className="row-main"><span className="name">{s.sale.company}</span><span className="sub">{shares(s.sale.shares)} accions, {dmy(s.sale.date)}</span></span><span className="row-end"><span className={`name ${tone(s.gain)}`}>{signedEur(s.gain)}</span>{s.deferred > 0 && <span className="sub">{eur(s.deferred)} ajornats</span>}</span></div>
      <Line k="Valor de transmissió" v={eur(s.proceeds)} />
      {s.lots.map((l, i) => <Line key={i} k={`Adquisició del ${dmy(l.date)}, ${shares(l.shares)}`} v={eur(l.cost)} />)}
      {s.released > 0 && <Line k="Pèrdua ajornada que ara compta" v={minus(s.released)} />}
    </div>
  );
}
