// Dev-only sample content for `?demo` screenshots. Clearly fake: "Exemple" titles and example.com links. Never shipped (guarded by import.meta.env.DEV).
import type { Entity } from '@inversions/shared';

export function demoExtras(today: string): Partial<{ [K in 'news' | 'opportunities' | 'discarded' | 'history' | 'analyses' | 'movements' | 'closes' | 'prices' | 'dividends' | 'funds' | 'profiles' | 'notes' | 'views' | 'summaries']: Entity[K][] }> {
  const ago = (n: number) => new Date(Date.parse(today + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
  const walk = (ticker: string, start: number, drift: number) =>
    Array.from({ length: 40 }, (_, i) => ({ ticker, d: ago(40 - i), eur: +(start * (1 + drift * i + 0.03 * Math.sin(i / 3))).toFixed(2) }));
  const closes = (ticker: string, end: number, drift: number, wave: number) => ({
    ticker, fetched: today, source: 'Exemple',
    points: Array.from({ length: 500 }, (_, i): [string, number] => [ago(500 - i), +(end * (1 - drift * (500 - i)) * (1 + wave * Math.sin(i / 11) + (wave / 2) * Math.sin(i / 3))).toFixed(2)]),
  });
  const shares = [{ c: closes('MSFT', 392, 0.0004, 0.04), company: 'Microsoft' }, { c: closes('ASML', 652, 0.0003, 0.06), company: 'ASML Holding' }, { c: closes('GOOGL', 168, 0.0006, 0.04), company: 'Alphabet' }];
  // Payment days relative to today, so every state shows: paid, paid but not recorded, announced and estimated.
  const pays = (ticker: string, amount: number, exDays: number[], lag: number) => ({ ticker, fetched: today, source: 'Exemple', currency: 'USD', eurRate: 0.86, items: exDays.map((n) => ({ ex: ago(n), pay: ago(n - lag), amount })) });
  const pcts = <K extends string>(k: K, o: Record<string, number>) => Object.entries(o).map(([id, pct]) => ({ [k]: id, pct })) as never;
  return {
    notes: [{ id: 'MSFT', tags: ['Llarg termini', 'IA'], note: "Nota d'exemple: per què la tinc i què vull vigilar.", updated: today }, { id: 'Fons MSCI World', tags: ['Llarg termini'], note: '', updated: today }, { id: 'GOOGL', tags: ['IA'], note: '', updated: today }],
    views: [{ id: 'v1', name: 'Llarg termini', accounts: [], tags: ['Llarg termini'] }],
    summaries: [{ id: ago(2), date: ago(2), title: 'Setmana d\'exemple', body: "Com ha anat\nText d'exemple amb la setmana de la cartera.\n\nQuè ha passat\nText d'exemple amb una notícia i la seva font.\n\nDates que venen\nText d'exemple.", sources: ['https://example.com/r1'] }, { id: ago(9), date: ago(9), title: 'Setmana anterior d\'exemple', body: "Text d'exemple.", sources: [] }],
    funds: [
      { item: 'Fons MSCI World', isin: 'IE0000000001', asOf: ago(46), source: 'Exemple', url: 'https://example.com/fons', ter: 0.18, companies: [['Nvidia', 'NVDA', 5.2], ['Apple', 'AAPL', 4.6], ['Microsoft', 'MSFT', 4.1], ['Alphabet', 'GOOGL', 3.4], ['Amazon', 'AMZN', 2.7], ['Broadcom', 'AVGO', 1.8], ['Meta', 'META', 1.7], ['JPMorgan', 'JPM', 1]].map(([name, ticker, pct]) => ({ name, ticker, pct }) as { name: string; ticker: string; pct: number }),
        sectors: pcts('sector', { tecnologia: 26, finances: 16, industria: 11, 'consum-discrecional': 10, salut: 9.5, comunicacions: 8.5, 'consum-basic': 5.5, energia: 3.5, materials: 3.2, serveis: 2.6, immobiliari: 2 }), countries: pcts('country', { US: 71, JP: 5.5, GB: 3.6, CA: 3.2, FR: 2.6, DE: 2.3, CH: 2.3 }) },
      { item: 'Fons mercats emergents', asOf: ago(16), source: 'Exemple', ter: 0.23, companies: [{ name: 'TSMC', ticker: 'TSM', pct: 11 }, { name: 'Tencent', pct: 5 }, { name: 'Samsung', pct: 4 }], sectors: pcts('sector', { tecnologia: 27, finances: 22, 'consum-discrecional': 12 }), countries: pcts('country', { CN: 28, TW: 20, IN: 16, KR: 12 }) },
    ],
    profiles: [{ ticker: 'MSFT', sector: 'tecnologia', country: 'US', asOf: today, source: 'Exemple' }, { ticker: 'GOOGL', sector: 'comunicacions', country: 'US', asOf: today, source: 'Exemple' }, { ticker: 'ASML', sector: 'tecnologia', country: 'NL', asOf: today, source: 'Exemple' }],
    dividends: [pays('MSFT', 0.91, [293, 202, 111, 20, -64], 21), pays('ASML', 1.9, [310, 219, 128, 6], 5), pays('GOOGL', 0.21, [285, 194, 103, 9], 14), pays('KO', 0.53, [280, 190, 100, 15], 17)],
    prices: shares.map(({ c, company }) => ({ ticker: c.ticker, company, priceEur: c.points.at(-1)![1], asOf: c.points.at(-1)![0], source: c.source })),
    closes: [...shares.map((s) => s.c), closes('IDX:URTH', 160, 0.0004, 0.015), closes('IDX:SPY', 640, 0.0005, 0.02)],
    history: [...walk('KO', 60, 0.002), ...walk('JNJ', 150, -0.003), ...walk('MSFT', 415, -0.0015)],
    movements: [
      { id: 'm1', type: 'aportacio', date: ago(38), accountId: 'fons', item: 'Fons MSCI World', amount: 240, fromCash: false, applied: false },
      { id: 'm2', type: 'aportacio', date: ago(12), accountId: 'fons', item: 'Fons MSCI World', amount: 240, fromCash: false, applied: false },
      { id: 'm3', type: 'dividend', date: ago(4), accountId: 'tr', ticker: 'MSFT', company: 'Microsoft', gross: 2.1, taxForeign: 0.32, taxSpain: 0.34, applied: false },
      { id: 'm4', type: 'venda', date: ago(2), accountId: 'tr', ticker: 'GOOGL', company: 'Alphabet', shares: 0.4, price: 172, fee: 1, applied: false },
    ],
    news: [
      { id: 'd1', date: today, time: '09:30', ticker: 'MSFT', company: 'Microsoft', scope: 'cartera', title: 'Exemple: titular sobre una empresa de la cartera', summary: 'Resum d\'exemple per revisar el disseny.', impact: 'negatiu', rumor: false, source: 'Exemple', url: 'https://example.com/1' },
      { id: 'd2', date: today, ticker: 'GOOGL', company: 'Alphabet', scope: 'cartera', title: 'Exemple: notícia no confirmada', impact: 'incert', rumor: true, source: 'Exemple', url: 'https://example.com/2' },
      { id: 'd3', date: ago(1), ticker: 'KO', company: 'Coca-Cola', scope: 'seguiment', title: 'Exemple: notícia d\'una empresa seguida', impact: 'positiu', rumor: false, source: 'Exemple', url: 'https://example.com/3' },
      { id: 'd4', date: ago(1), ticker: 'XMPL', company: 'Empresa Exemple', scope: 'mercat', title: 'Exemple: notícia de mercat amb botó Seguir', impact: 'incert', rumor: false, source: 'Exemple', url: 'https://example.com/4', size: 'Mitjana', sector: 'Indústria', why: 'Motiu d\'exemple.', risk: 'Risc d\'exemple.' },
    ],
    opportunities: [
      { id: 'o1', date: ago(2), company: 'Oportunitat Exemple', ticker: 'OPEX', size: 'Mitjana', sector: 'Salut', what: 'Què ha passat (exemple).', why: 'Per què seguir-la (exemple).', watchFor: 'Resultats del trimestre (exemple).', risk: 'Risc principal (exemple).', url: 'https://example.com/o1' },
    ],
    analyses: [{
      ticker: 'KO', company: 'Coca-Cola', date: ago(3), theme: 'consum',
      scores: [{ criterion: 'Qualitat del negoci', score: 4, note: 'Nota d\'exemple.' }, { criterion: 'Salut financera', score: 5, note: 'Nota d\'exemple.' }, { criterion: 'Valoració', score: 2, note: 'Nota d\'exemple.' }, { criterion: 'Encaix a la cartera', score: 3, note: 'Nota d\'exemple.' }],
      checklist: [{ item: 'Entenc com guanya diners.', ok: true }, { item: 'Hi ha pressupost després dels trams pendents.', ok: false }, { item: 'Cap esdeveniment en els propers dies.', ok: null }],
      strategy: 'Estratègia d\'exemple:\n1r tram: 100 € després dels resultats (exemple).\n2n tram: 100 € el mes següent.', verdict: 'seguir',
      body: 'Text d\'exemple de l\'anàlisi.', sources: ['https://example.com/a1'],
    }],
    discarded: [{ ticker: 'DSCX', company: 'Descartada Exemple', date: ago(5), reason: 'Motiu d\'exemple.', comebackIf: 'Condició d\'exemple.' }],
  };
}
