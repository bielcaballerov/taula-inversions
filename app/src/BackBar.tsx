/** Header of a sub-screen: back link + title. */
export function BackBar({ to, label, title }: { to: string; label: string; title: string }) {
  return (
    <div className="topbar" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
      <a className="link" href={to} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>‹ {label}</a>
      <h1 className="title">{title}</h1>
    </div>
  );
}
