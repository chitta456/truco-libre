/** Barra de arriba fuera de la partida: título, silenciar y ajustes. */
export function TopBar({ muted, onMute, onSettings }: { muted: boolean; onMute: () => void; onSettings: () => void }) {
  return (
    <header className="topbar">
      <h1>Truco Libre</h1>
      <div className="topbar-actions">
        <button type="button" onClick={onMute} title={muted ? 'Activar sonido' : 'Silenciar'} aria-label={muted ? 'Activar sonido' : 'Silenciar'}>
          {muted ? '🔇' : '🔊'}
        </button>
        <button type="button" onClick={onSettings} title="Ajustes" aria-label="Ajustes">
          ⚙<span className="label-long"> Ajustes</span>
        </button>
      </div>
    </header>
  );
}
