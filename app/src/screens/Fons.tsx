import { useState } from 'react';
import { daysBetween, holdings, xray, type CompanyExposure, type Sector } from '@inversions/shared';
import type { Data } from '../data';
import { TickerAvatar } from '../brand';
import { Card, Tile } from '../ui';
import { dmy, eur, initials, num, pct } from '../format';

const SECTOR: Record<Sector, string> = {
  tecnologia: 'Tecnologia', comunicacions: 'Comunicacions', 'consum-discrecional': 'Consum no essencial', 'consum-basic': 'Consum bàsic', salut: 'Salut', finances: 'Finances',
  industria: 'Indústria', energia: 'Energia', materials: 'Materials', serveis: 'Aigua, llum i gas', immobiliari: 'Immobiliari',
};
const regions = new Intl.DisplayNames('ca', { type: 'region' });
const country = (c: string) => { try { return regions.of(c) ?? c; } catch { return c; } };
const TOP = 10, SHORT = 6;

/** Looks through the funds: companies, sectors, countries and costs of everything invested. */
export function Fons({ data, today }: { data: Data; today: string }) {
  const [all, setAll] = useState(false);
  const x = xray(holdings(data.accounts, data.owned, data.prices), data.funds, data.profiles);
  const used = data.funds.filter((f) => x.costs.items.some((c) => c.name === f.item));
  if (!used.length) return (
    <Card title="Encara no se sap què hi ha dins dels fons">
      <p className="detail">Claude ho pot llegir a la fitxa oficial de cada fons i desar-ho aquí, amb la font i la data. Obre Claude i demana-li: «Actualitza la composició dels meus fons». Tingues a mà l'ISIN de cada un, el codi de 12 caràcters que surt al teu broker.</p>
      <p className="detail">Veuràs les empreses, els sectors i els països de dins, si es repeteixen amb les teves accions, i què et costen els fons cada any.</p>
    </Card>
  );
  const shown = all ? x.companies : x.companies.slice(0, TOP), max = x.companies[0]?.total ?? 1;
  return (
    <>
      <dl className="tiles four">
        <Tile label="Empresa amb més pes" value={x.companies[0] ? x.companies[0].name : 'Cap'} />
        <Tile label="Accions repetides" value={x.overlap.length ? `${x.overlap.length} ${x.overlap.length === 1 ? 'empresa' : 'empreses'}` : 'Cap'} />
        <Tile label="Cost anual dels fons" value={x.costs.ter === null ? 'Sense dades' : `≈ ${eur(x.costs.year)}`} />
        <Tile label="Fons amb detall" value={pct(x.coverage, false)} />
      </dl>
      <div className="split">
        <div className="stack">
          <Card title="Empreses" note={`Percentatge de tot el que tens invertit. Les fitxes només publiquen les empreses més grans, que aquí són el ${pct(x.coverage, false)} dels fons: el pes real pot ser més alt.`}>
            <p className="detail split-key"><span><i style={{ background: 'var(--p1)' }} />Accions teves</span><span><i className="through" style={{ background: 'var(--p1)' }} />A través dels fons</span></p>
            {shown.map((c) => <Company key={c.key} c={c} max={max} />)}
            {x.companies.length > TOP && <button className="btn small" type="button" onClick={() => setAll(!all)}>{all ? 'Mostra menys' : `Mostra les ${x.companies.length}`}</button>}
          </Card>
          {x.pairs.length > 0 && (
            <Card title="Fons que s'assemblen" note="Part que comparteixen segons les empreses que publiquen tots dos. És un mínim.">
              {x.pairs.map((p) => <div key={p.a + p.b} className="row"><span className="row-main"><span className="name">{p.a}</span><span className="sub">{p.b}</span></span><span className="row-end"><span className="name">{pct(p.pct, false)}</span></span></div>)}
            </Card>
          )}
        </div>
        <div className="stack">
          <Slices title="Sectors" data={x.sectors} name={(id) => SECTOR[id as Sector]} color="var(--p1)" />
          <Slices title="Països" data={x.countries} name={country} color="var(--p2)" />
          <Card title="Què costen els fons" note="Despeses corrents, calculades amb el valor d'avui. Ja es descompten del preu del fons: no veuràs cap rebut.">
            {x.costs.items.map((c) => <div key={c.name} className="row"><span className="row-main"><span className="name">{c.name}</span><span className="sub">{c.ter === null ? 'Cost desconegut' : `${num(c.ter)} % a l'any`}</span></span><span className="row-end"><span className="name">{c.year === null ? 'Sense dades' : `≈ ${eur(c.year)}`}</span><span className="sub">de {eur(c.value)}</span></span></div>)}
            {x.costs.ter !== null && x.costs.items.length > 1 && <div className="summary-line"><span>Mitjana, {num(x.costs.ter)} %</span><b>≈ {eur(x.costs.year)} a l'any</b></div>}
          </Card>
          <Card title="D'on surten les dades">
            {used.map((f) => { const old = daysBetween(f.asOf, today) > 30; return (
              <div key={f.item} className="row"><span className="row-main"><span className="name">{f.item}</span><span className="sub">{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer">{f.source}</a> : f.source}{f.isin && `, ${f.isin}`}</span></span><span className="row-end"><span className="sub">{dmy(f.asOf)}</span>{old && <span className="sub">Té més de 30 dies</span>}</span></div>
            ); })}
            {x.missing.length > 0 && <p className="detail">Sense dades: {x.missing.join(', ')}.</p>}
            {x.noProfile.length > 0 && <p className="detail">Accions sense sector ni país: {x.noProfile.join(', ')}.</p>}
            <p className="detail">Per actualitzar-ho, demana a Claude: «Actualitza la composició dels meus fons».</p>
          </Card>
        </div>
      </div>
    </>
  );
}

function Company({ c, max }: { c: CompanyExposure; max: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button className="weight" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {c.ticker ? <TickerAvatar ticker={c.ticker} size={36} /> : <span className="avatar plain" style={{ width: 36, height: 36, fontSize: 12 }} aria-hidden="true">{initials(c.name)}</span>}
        <span className="weight-main">
          <span className="weight-top"><b>{c.name}</b><b>{eur(c.total)}</b></span>
          <span className="weight-bar split-bar"><i><u style={{ width: `${(c.direct / max) * 100}%`, background: 'var(--p1)' }} /><u className="through" style={{ width: `${(c.through / max) * 100}%`, background: 'var(--p1)' }} /></i><span>{num(c.share)} %</span></span>
        </span>
      </button>
      {open && <div>
        {c.direct > 0 && <div className="summary-line"><span>Accions teves</span><b>{eur(c.direct)}</b></div>}
        {c.parts.map((p) => <div key={p.fund} className="summary-line"><span>{p.fund}, {num(p.pct)} % del fons</span><b>{eur(p.value)}</b></div>)}
      </div>}
    </div>
  );
}

function Slices({ title, data, name, color }: { title: string; data: { items: { id: string; value: number; share: number }[]; unknown: number; base: number }; name: (id: string) => string; color: string }) {
  const none = data.base > 0 ? (data.unknown / data.base) * 100 : 0, [all, setAll] = useState(false);
  const row = (key: string, label: string, share: number, value: number, fill: string) => (
    <div key={key} className="weight"><span className="weight-main"><span className="weight-top"><b>{label}</b><b>{eur(value)}</b></span><span className="weight-bar"><i><u style={{ width: `${Math.min(100, share)}%`, background: fill }} /></i><span>{num(share)} %</span></span></span></div>
  );
  return (
    <Card title={title} note="Accions i fons junts. El bitcoin i l'efectiu no hi compten.">
      {(all ? data.items : data.items.slice(0, SHORT)).map((s) => row(s.id, name(s.id), s.share, s.value, color))}
      {none >= 0.5 && row('none', 'Sense detall', none, data.unknown, 'var(--text2)')}
      {data.items.length > SHORT && <button className="btn small" type="button" onClick={() => setAll(!all)}>{all ? 'Mostra menys' : `Mostra'ls tots, ${data.items.length}`}</button>}
    </Card>
  );
}
