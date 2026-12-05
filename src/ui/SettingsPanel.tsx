import type { SoundSettings } from '../audio/settings';
import { speak } from '../audio/voice';

interface Props {
  value: SoundSettings;
  onChange: (s: SoundSettings) => void;
  onClose: () => void;
}

export function SettingsPanel({ value, onChange, onClose }: Props) {
  const set = (patch: Partial<SoundSettings>) => onChange({ ...value, ...patch });
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-body settings" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
        <h2>Ajustes</h2>

        <div className="setting">
          <label className="switch">
            <input type="checkbox" checked={value.music} onChange={(e) => set({ music: e.target.checked })} />
            <span>Música de fondo</span>
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={value.musicVolume}
            disabled={!value.music}
            onChange={(e) => set({ musicVolume: Number(e.target.value) })}
            aria-label="Volumen de la música"
          />
        </div>

        <div className="setting">
          <label className="switch">
            <input type="checkbox" checked={value.sfx} onChange={(e) => set({ sfx: e.target.checked })} />
            <span>Efectos de sonido</span>
          </label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={value.sfxVolume}
            disabled={!value.sfx}
            onChange={(e) => set({ sfxVolume: Number(e.target.value) })}
            aria-label="Volumen de los efectos"
          />
        </div>

        <div className="setting">
          <label className="switch">
            <input type="checkbox" checked={value.voice} onChange={(e) => set({ voice: e.target.checked })} />
            <span>Voz en los cantos</span>
          </label>
          <button type="button" disabled={!value.voice} onClick={() => speak('¡Quiero retruco!', 1, value.sfxVolume)}>
            Probar
          </button>
        </div>
        <p className="hint">La voz es la de tu dispositivo: según el celular o navegador puede sonar robótica.</p>

        <div className="setting">
          <label className="switch">
            <input type="checkbox" checked={value.muted} onChange={(e) => set({ muted: e.target.checked })} />
            <span>Silenciar todo</span>
          </label>
        </div>
      </div>
    </div>
  );
}
