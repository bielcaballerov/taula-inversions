import { Component, type ReactNode } from 'react';

/** A broken screen must not leave the whole app blank. The navigation stays, and reloading also brings the latest version. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="section" role="alert">
        <h1 className="title">Aquesta pantalla ha fallat</h1>
        <p className="detail">Les teves dades estan desades. Torna a carregar l'app; si continua fallant, baixa una còpia de seguretat a Ajustos.</p>
        <button className="btn primary" type="button" onClick={() => location.reload()}>Torna a carregar</button>
      </div>
    );
  }
}
