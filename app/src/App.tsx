import { Ajustos } from './screens/Ajustos';
import { bioName, lockEnabled, markUnlocked, passkeysSupported, signInWithFaceId, unlockedAt, verifyOnDevice } from './faceid';
import { shouldLock } from './lock';
import { useAutoQuotes } from './quotes';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { DEMO, supabase, todayLocal, useData, useSession } from './data';
import { Inici } from './screens/Inici';
import { Cartera } from './screens/Cartera';
import { Noticies } from './screens/Noticies';
import { Seguiment } from './screens/Seguiment';
import { Compres } from './screens/Compres';
import { Pla } from './screens/Pla';
import { Capital } from './screens/Capital';
import { Analisis } from './screens/Analisis';
import { IconChart, IconEye, IconHome, IconNews, IconUser, Mark } from './icons';

const ROUTES = [
  { path: '', label: 'Inici', icon: <IconHome /> },
  { path: 'cartera', label: 'Cartera', icon: <IconChart /> },
  { path: 'noticies', label: 'Notícies', icon: <IconNews /> },
  { path: 'seguiment', label: 'Seguiment', icon: <IconEye /> },
  { path: 'perfil', label: 'Perfil', icon: <IconUser /> },
] as const;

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
  const { data, status, put, follow } = useData(session.user.id);
  useAutoQuotes(data, status, put);
  const today = todayLocal();

  const [section, param] = route.split('/');
  // Sub-screens light up their parent in the navigation.
  const navRoute = ({ compres: 'cartera', pla: 'cartera', capital: 'cartera', analisis: 'perfil', ajustos: 'perfil' } as Record<string, string>)[section!] ?? section;

  let screen: ReactNode;
  if (route === 'cartera') screen = <Cartera data={data} today={today} />;
  else if (section === 'compres') screen = <Compres data={data} put={put} />;
  else if (section === 'pla') screen = <Pla data={data} put={put} />;
  else if (section === 'capital') screen = <Capital data={data} />;
  else if (section === 'analisis') screen = <Analisis data={data} today={today} ticker={param ? decodeURIComponent(param) : null} />;
  else if (route === 'ajustos') screen = <Ajustos data={data} put={put} />;
  else if (route === 'perfil') screen = <Perfil session={session} />;
  else if (route === 'noticies') screen = <Noticies data={data} today={today} follow={follow} />;
  else if (route === 'seguiment') screen = <Seguiment data={data} today={today} follow={follow} />;
  else screen = <Inici data={data} today={today} put={put} status={status} />;

  return (
    <>
      <nav className="nav" aria-label="Seccions">
        <span className="brand"><Mark />Inversions</span>
        {ROUTES.map((r) => (
          <a key={r.path} href={`#/${r.path}`} aria-current={navRoute === r.path ? 'page' : undefined}>{r.icon}{r.label}</a>
        ))}
      </nav>
      <main className="main">{screen}</main>
    </>
  );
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

function Perfil({ session }: { session: Session }) {
  return (
    <>
      <div className="topbar"><span className="title">Perfil</span></div>
      <section className="section menu" aria-label="Eines">
        {[['#/compres', 'Compres', 'Registrar una compra i historial'], ['#/pla', 'Pla de compres', 'Trams pendents, fets i descartats'],
          ['#/capital', 'Capital nou', 'Simular com repartir diners nous'], ['#/analisis', 'Anàlisis', "Fitxes d'empreses fetes amb Claude"], ['#/ajustos', 'Ajustos', 'Preus sense Claude i còpia de seguretat']].map(([href, name, sub]) => (
          <a key={href} className="row" href={href}><span className="row-main"><span className="name">{name}</span><span className="sub">{sub}</span></span><span className="chev" aria-hidden="true">›</span></a>
        ))}
      </section>
      <section className="section">
        <div className="row"><div className="row-main"><span className="name">Compte</span><span className="sub">{session.user.email}</span></div></div>
        <div className="row"><button className="btn" onClick={() => signOut(session)}>Tanca la sessió</button></div>
      </section>
      <p className="disclaimer">Eina personal per entendre la teva situació. No és assessorament financer.</p>
    </>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <main className="login"><p>{children}</p></main>;
}
