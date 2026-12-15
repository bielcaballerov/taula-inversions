import { TickerAvatar } from '../brand';
import { daysBetween, type Analysis } from '@inversions/shared';
import type { Data } from '../data';
import { Card, TopBar } from '../ui';
import { dmy } from '../format';
import { safeHref } from './Noticies';

const VERDICT: Record<Analysis['verdict'], string> = { seguir: 'Seguir-la', esperar: 'Esperar', descartar: 'Descartar-la' };
const level = (s: number) => (s >= 4 ? { c: 'g', t: 'verd' } : s === 3 ? { c: 'y', t: 'groc' } : { c: 'r', t: 'vermell' });
const mentionsAnthropic = (a: Analysis) => /anthropic/i.test(`${a.company} ${a.ticker} ${a.body} ${a.strategy}`);

/** Five-step meter per criterion. */
export const Scores = ({ scores, notes }: { scores: Analysis['scores']; notes?: boolean }) => (
  <>{scores.map((s) => {
    const l = level(s.score);
    return (
      <div key={s.criterion} className="score-row">
        <span>{s.criterion}</span><span className="steps" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <u key={n} className={n <= s.score ? l.c : ''} />)}</span><b>{s.score}/5<span className="sr-only"> ({l.t})</span></b>
        {notes && <p className="detail">{s.note}</p>}
      </div>
    );
  })}</>
);

export function AnalysisList({ data }: { data: Data }) {
  const list = [...data.analyses].sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return <p className="muted">Encara no hi ha cap anàlisi. Escriu /analitza-empresa a Claude i apareixerà aquí.</p>;
  return (
    <Card>
      {list.map((x) => {
        const avg = x.scores.reduce((s, c) => s + c.score, 0) / (x.scores.length || 1);
        return (
          <a key={x.ticker} className="row" href={`#/analisis/${encodeURIComponent(x.ticker)}`}>
            <TickerAvatar ticker={x.ticker} />
            <span className="row-main"><span className="name">{x.company}</span><span className="sub">{dmy(x.date)}{x.scores.length ? `, mitjana ${avg.toFixed(1).replace('.', ',')} de 5` : ''}</span></span>
            <span className={`verdict ${x.verdict}`}>{VERDICT[x.verdict]}</span>
          </a>
        );
      })}
    </Card>
  );
}

export function Analisis({ data, ticker, today }: { data: Data; ticker: string; today: string }) {
  const a = data.analyses.find((x) => x.ticker === ticker);
  const back = { to: '#/analisis', label: 'Anàlisi' };
  if (!a) return <><TopBar back={back} title={ticker} /><p className="muted">No hi ha cap anàlisi d'aquesta empresa.</p></>;

  const old = daysBetween(a.date, today) > 30;
  return (
    <>
      <TopBar back={back} title={a.company} />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className={`verdict ${a.verdict}`}>{VERDICT[a.verdict]}</span>
        <span className="muted" style={{ fontSize: 14 }}>Anàlisi del {dmy(a.date)}{a.theme ? `, ${a.theme}` : ''}</span>
      </div>
      {old && <div className="alert" role="note"><span>Aquesta anàlisi té més de 30 dies: les dades poden haver canviat. Torna-la a fer amb /analitza-empresa.</span></div>}
      {mentionsAnthropic(a) && <p className="note"><b>Conflicte d'interessos:</b> aquesta anàlisi l'ha feta Claude, que és un model d'Anthropic.</p>}
      <p className="note">Informació per decidir tu, no una recomanació de compra o venda.</p>

      {a.scores.length > 0 && (
        <section className="section" aria-labelledby="h-sc">
          <div className="section-head"><h2 id="h-sc">Puntuació per criteris</h2></div>
          <Scores scores={a.scores} notes />
        </section>
      )}

      {a.checklist.length > 0 && (
        <section className="section" aria-labelledby="h-ch">
          <div className="section-head"><h2 id="h-ch">Abans de comprar</h2></div>
          {a.checklist.map((c) => (
            <div key={c.item} className="score-check">
              <b style={{ flex: 'none', width: 36, fontSize: 14 }} className={c.ok === true ? 'gain' : c.ok === false ? 'loss' : 'muted'}>{c.ok === true ? 'Sí' : c.ok === false ? 'No' : '?'}</b>
              <span style={{ fontSize: 15 }}>{c.item}</span>
            </div>
          ))}
        </section>
      )}

      <section className="section" aria-labelledby="h-st">
        <div className="section-head"><h2 id="h-st">Estratègia d'entrada per trams</h2></div>
        <p className="prose">{a.strategy}</p>
      </section>

      <section className="section" aria-labelledby="h-body">
        <div className="section-head"><h2 id="h-body">Anàlisi</h2></div>
        <p className="prose">{a.body}</p>
      </section>

      {a.sources.length > 0 && (
        <section className="section" aria-labelledby="h-src">
          <div className="section-head"><h2 id="h-src">Fonts</h2></div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15 }}>
            {a.sources.map((u) => <li key={u}>{safeHref(u) ? <a href={safeHref(u)} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{u}</a> : u}</li>)}
          </ul>
        </section>
      )}
    </>
  );
}
