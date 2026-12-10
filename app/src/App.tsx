import { Ajustos } from './screens/Ajustos';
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
import { IconChart, IconEye, IconHome, IconNews, IconUser } from './icons';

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
  return <Shell session={session} />;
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
        <span className="brand">Inversions</span>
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
    setBusy(false);
  };
  return (
    <main className="login">
      <h1>Inversions</h1>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label className="field">Correu<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field">Contrasenya<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Entrant…' : 'Entra'}</button>
      </form>
      <p className="disclaimer">Eina personal per entendre la teva situació. No és assessorament financer.</p>
    </main>
  );
}

function Perfil({ session }: { session: Session }) {
  const signOut = async () => {
    localStorage.removeItem(`inversions:${session.user.id}`); // don't leave financial data on a shared device
    await supabase?.auth.signOut();
  };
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
        <div className="row"><button className="btn" onClick={signOut}>Tanca la sessió</button></div>
      </section>
      <p className="disclaimer">Eina personal per entendre la teva situació. No és assessorament financer.</p>
    </>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <main className="login"><p>{children}</p></main>;
}
