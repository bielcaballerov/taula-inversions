import { bioName, lockEnabled, markUnlocked, passkeysSupported, signInWithFaceId, unlockedAt, verifyOnDevice } from './faceid';
import { shouldLock } from './lock';
import { useAutoQuotes } from './quotes';
import { useAutoCloses } from './closes';
import { useAutoPayouts } from './payouts';
import { getPicked, savePicked, viewData } from './views';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { Session } from '@supabase/supabase-js';
import { DEMO, supabase, todayLocal, useData, useSession } from './data';
import { Inici } from './screens/Inici';
import { Cartera } from './screens/Cartera';
import { Ajustos } from './screens/Ajustos';
import { Analisi } from './screens/Analisi';
import { Analisis } from './screens/Analisis';
import { Capital } from './screens/Capital';
import { Empresa } from './screens/Empresa';
import { Importa } from './screens/Importa';
import { Moviments } from './screens/Moviments';
import { Noticies } from './screens/Noticies';
import { Nou } from './screens/Nou';
import { Organitza } from './screens/Organitza';
import { Pla } from './screens/Pla';
import { Seguiment } from './screens/Seguiment';
import { ErrorBoundary } from './ErrorBoundary';
import { AccountDialog } from './AccountDialog';
import { Cerca } from './Cerca';
import { TypeAvatar } from './brand';
import { TopBar } from './ui';
import { dmy, eur } from './format';
import { accountValue, type Account } from '@inversions/shared';
import { CalendarCheck, ChartNoAxesCombined, ChartPie, Layers, Newspaper, Plus } from 'lucide-react';
import { Mark } from './icons';

const ROUTES = [
  { path: '', label: 'Inici', Icon: ChartNoAxesCombined },
  { path: 'cartera', label: 'Cartera', Icon: Layers },
  { path: 'pla', label: 'Pla', Icon: CalendarCheck },
  { path: 'analisi', label: 'Anàlisi', Icon: ChartPie },
  { path: 'noticies', label: 'Notícies', Icon: Newspaper },
] as const;
// Sub-screens light up their parent in the navigation.
const PARENT: Record<string, string> = { moviments: 'cartera', nou: 'cartera', importa: 'cartera', organitza: 'cartera', seguiment: 'cartera', empresa: 'cartera', capital: 'pla', analisis: 'analisi' };

const routeFromHash = () => location.hash.replace(/^#\/?/, '');

export function App() {
  const session = useSession();
  if (!supabase && !DEMO) return <Message>Falten VITE_SUPABASE_URL i VITE_SUPABASE_ANON_KEY al fitxer .env.</Message>;
  if (session === undefined) return null;
  if (!session) return <Login />;
  return <LockGate session={session}><Shell session={session} /></LockGate>;
}

function Shell({ session }: { session: Session }) {
  const [route, setRoute] = useState(routeFromHash);
  useEffect(() => {
    const on = () => { setRoute(routeFromHash()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const { data, status, put, remove, follow } = useData(session.user.id);
  useAutoQuotes(data, status, put);
  useAutoCloses(data, status, put);
  useAutoPayouts(data, status, put);
  const before = useRef<string | null>(null); // route on screen before this one
  const today = todayLocal();
  const [picked, setPicked] = useState(getPicked);
  const view = { picked, onPick: (v: string) => { savePicked(v); setPicked(v); } };
  const shown = useMemo(() => viewData(data, picked), [data, picked]);

  const [section = '', rawParam, extra, day, amount] = route.split('/');
  const param = rawParam ? decodeURIComponent(rawParam) : null;
  const active = PARENT[section] ?? section;

  let screen: ReactNode;
  if (section === 'cartera') screen = <Cartera data={shown} full={data} {...view} today={today} put={put} />;
  else if (section === 'empresa' && param) screen = <Empresa key={param} put={put} remove={remove} data={data} today={today} ticker={param} />;
  else if (section === 'seguiment') screen = <Seguiment data={data} today={today} follow={follow} />;
  else if (section === 'moviments') screen = <Moviments data={data} today={today} put={put} remove={remove} />;
  else if (section === 'importa') screen = <Importa data={data} put={put} />;
  else if (section === 'organitza') screen = <Organitza data={data} put={put} remove={remove} onPick={view.onPick} />;
  else if (section === 'nou') screen = <Nou key={`${param}/${day}`} data={data} put={put} type={param} ticker={extra && decodeURIComponent(extra)} day={day} amount={amount} />;
  else if (section === 'pla') screen = <Pla data={data} today={today} put={put} />;
  else if (section === 'capital') screen = <Capital data={data} />;
  else if (section === 'analisis' && param) screen = <Analisis data={data} today={today} ticker={param} />;
  else if (section === 'analisi' || section === 'analisis') screen = <Analisi data={shown} full={data} {...view} today={today} tab={section === 'analisis' ? 'empreses' : param ?? 'posicions'} />;
  else if (section === 'ajustos') screen = <Ajustos data={data} put={put} />;
  else if (section === 'perfil') screen = <Perfil session={session} accounts={data.accounts} value={(a) => accountValue(a, data.owned, data.prices)} put={put} />;
  else if (section === 'noticies') screen = <Noticies data={data} today={today} tab={param ?? 'cartera'} follow={follow} />;
  else screen = <Inici data={shown} full={data} {...view} today={today} put={put} status={status} />;

  return (
    <div className="shell">
      <button type="button" className="skip" onClick={() => document.querySelector<HTMLElement>('main h1')?.focus()}>Ves al contingut</button>
      <nav className="nav" aria-label="Seccions">
        <span className="brand"><Mark />Inversions</span>
        {ROUTES.map(({ path, label, Icon }) => (
          <a key={path} href={`#/${path}`} aria-current={active === path ? 'page' : undefined}><Icon size={21} aria-hidden="true" />{label}</a>
        ))}
        <a className="btn primary nav-add" href="#/nou"><Plus size={18} aria-hidden="true" />Registrar</a>
      </nav>
      <main className={['', 'cartera', 'empresa', 'seguiment', 'moviments', 'pla', 'analisi'].includes(section) ? 'main wide' : 'main'}>
        <ErrorBoundary key={section}>
          {screen}
          <Arrival route={route} before={before} />
        </ErrorBoundary>
        {['', 'cartera', 'moviments', 'seguiment', 'pla'].includes(section) && <a className="fab" href="#/nou" aria-label="Registrar un moviment"><Plus size={26} aria-hidden="true" /></a>}
      </main>
      <Cerca data={data} />
    </div>
  );
}

/**
 * Tells screen readers and keyboards that the screen changed: page title, and focus on the open tab or the heading.
 * Rendered after the screen, so its heading is already there.
 */
function Arrival({ route, before }: { route: string; before: RefObject<string | null> }) {
  useEffect(() => {
    const h1 = document.querySelector<HTMLElement>('main h1'), tab = document.querySelector<HTMLElement>('main :is(.tabs, .types) [aria-current]');
    const name = [tab?.textContent, h1?.textContent].filter(Boolean).join(', ');
    document.title = name ? `${name} | Taula d'inversions` : "Taula d'inversions";
    if (h1) h1.tabIndex = -1;
    const last = before.current, lost = document.activeElement === document.body;
    before.current = route;
    if (last === null || last === route) return; // just opened
    // Changing tab keeps the focus where it is, unless the tab itself was redrawn.
    if (last.split('/')[0] !== route.split('/')[0] || lost) ((lost && tab) || h1)?.focus({ preventScroll: true });
  }, [route, before]);
  return null;
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    if (error) setError(error.message.includes('Invalid') ? 'Correu o contrasenya incorrectes.' : "No s'ha pogut entrar. Comprova la connexió.");
    else markUnlocked();
    setBusy(false);
  };
  const faceId = async () => {
    setBusy(true); setError('');
    const msg = await signInWithFaceId();
    if (msg) setError(msg);
    setBusy(false);
  };
  return (
    <main className="login">
      <h1><Mark size={26} />Inversions</h1>
      {passkeysSupported() && <button className="btn primary" type="button" onClick={faceId} disabled={busy}>Entra amb {bioName()}</button>}
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label className="field">Correu<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field">Contrasenya<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className={passkeysSupported() ? 'btn' : 'btn primary'} disabled={busy}>{busy ? 'Entrant…' : 'Entra amb la contrasenya'}</button>
      </form>
      <p className="disclaimer">Eina personal per entendre la teva situació. No és assessorament financer.</p>
    </main>
  );
}

async function signOut(session: Session) {
  localStorage.removeItem(`inversions:${session.user.id}`); // don't leave financial data on a shared device
  await supabase?.auth.signOut();
}

/** Hides the app behind Face ID on a cold start and after a minute in the background, if turned on in Ajustos. */
function LockGate({ session, children }: { session: Session; children: ReactNode }) {
  const [locked, setLocked] = useState(() => shouldLock(lockEnabled(), unlockedAt(), Date.now()));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let hiddenAt: number | null = null;
    const on = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt !== null && shouldLock(lockEnabled(), Math.max(hiddenAt, unlockedAt() ?? 0), Date.now())) setLocked(true);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const unlock = async (tapped: boolean) => {
    setBusy(true); setFailed(false);
    const ok = await verifyOnDevice();
    setBusy(false);
    if (ok) setLocked(false);
    else if (tapped) setFailed(true); // an automatic try can be refused by the browser without a tap: stay quiet
  };
  useEffect(() => { if (locked) void unlock(false); }, [locked]);
  if (!locked) return <>{children}</>;
  return (
    <main className="login">
      <h1><Mark size={26} />Inversions</h1>
      <p className="detail">L'app està bloquejada.</p>
      <button className="btn primary" type="button" onClick={() => unlock(true)} disabled={busy}>Desbloqueja amb {bioName()}</button>
      {failed && <p className="error" role="alert">No s'ha pogut confirmar que ets tu. Torna-ho a provar o entra amb la contrasenya.</p>}
      <button className="btn" type="button" onClick={() => signOut(session)}>Entra amb la contrasenya</button>
    </main>
  );
}

function Perfil({ session, accounts, value, put }: { session: Session; accounts: Account[]; value: (a: Account) => number; put: (k: 'accounts', a: Account[]) => Promise<void> }) {
  const [editing, setEditing] = useState<Account | null>(null);
  return (
    <>
      <TopBar back={{ to: '#/', label: 'Inici' }} title="Compte" />
      <section className="section" aria-labelledby="h-acc">
        <div className="section-head"><h2 id="h-acc">Comptes</h2><span className="muted small">Toca per editar</span></div>
        {accounts.map((a) => (
          <button key={a.id} className="row" onClick={() => setEditing(a)}>
            <TypeAvatar type={a.type} size={40} />
            <span className="row-main"><span className="name">{a.name}</span><span className="sub">Dades del {dmy(a.asOf)}</span></span>
            <span className="row-end"><span className="name">{eur(value(a))}</span>{a.monthly > 0 && <span className="sub">{eur(a.monthly)} al mes</span>}</span>
          </button>
        ))}
      </section>
      <section className="section" aria-label="Eines">
        {[['#/organitza', 'Etiquetes i vistes', 'Agrupa el que tens i desa-hi notes'], ['#/importa', 'Importar un CSV', 'Compres, vendes i dividends del teu broker'], ['#/capital', 'Simular capital nou', 'Com repartir diners nous amb les teves regles'], ['#/analisis', "Anàlisis d'empreses", 'Fitxes fetes amb Claude'], ['#/ajustos', 'Ajustos', 'Sostre, Face ID, preus i còpia de seguretat']].map(([href, name, sub]) => (
          <a key={href} className="row" href={href}><span className="row-main"><span className="name">{name}</span><span className="sub">{sub}</span></span></a>
        ))}
      </section>
      <section className="section">
        <div className="row"><div className="row-main"><span className="name">Sessió</span><span className="sub">{session.user.email}</span></div><button className="btn" onClick={() => signOut(session)}>Tanca la sessió</button></div>
      </section>
      <p className="disclaimer">Eina personal per entendre la teva situació. No és assessorament financer.</p>
      {editing && <AccountDialog account={editing} onClose={() => setEditing(null)} onSave={(a) => put('accounts', [a])} />}
    </>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <main className="login"><p>{children}</p></main>;
}
