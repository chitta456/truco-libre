import { Component, type ReactNode } from 'react';

/** Si algo falla al dibujar, en vez de una pantalla vacía: qué pasó (para mandar captura) y un botón para recargar. */
export class CrashGuard extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Truco Libre', error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="app">
        <header className="topbar">
          <h1>Truco Libre</h1>
        </header>
        <section className="setup-felt account">
          <p className="account-who">Algo falló al abrir la app.</p>
          <p className="field-hint">Probá recargar. Si vuelve a pasar, mandanos una captura de esta pantalla.</p>
          <p className="account-msg crash-detail">
            {error.message} · v{__APP_VERSION__} ({__BUILD_ID__})
          </p>
          <button type="button" className="gold-btn" onClick={() => location.reload()}>
            Recargar
          </button>
        </section>
      </div>
    );
  }
}
