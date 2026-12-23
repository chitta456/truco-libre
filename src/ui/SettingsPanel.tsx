import { useEffect, useState } from 'react';
import { TEST_BUILD } from '../account/config';
import type { SoundSettings } from '../audio/settings';
import { speak, voiceCheck, voicePacks, voicePacksLoaded } from '../audio/voice';
import { CardStyleContext, CardView } from './CardView';
import type { CardStyle, DeckView, UiPrefs } from './prefs';
import { CATALOG, owns, type Inventory } from '../shop';
import { lookOf } from './Shop';

const DECK: [DeckView, string][] = [
  ['boton', 'Con botón'],
  ['visible', 'Siempre'],
];

interface Props {
  value: SoundSettings;
  onChange: (s: SoundSettings) => void;
  prefs: UiPrefs;
  onPrefs: (p: UiPrefs) => void;
  inventory: Inventory;
  onClose: () => void;
}

export function SettingsPanel({ value, onChange, prefs, onPrefs, inventory, onClose }: Props) {
  // Los mazos que tenés (los demás, en la tienda de Personalizar).
  const decks = CATALOG.filter((i) => i.kind === 'mazo' && owns(inventory, i));
  const deck = lookOf(prefs, inventory).mazo as CardStyle;
  const set = (patch: Partial<SoundSettings>) => onChange({ ...value, ...patch });
  // En la app: si el celular no tiene la voz en español (o no arranca el motor), decir qué hacer.
  const [voiceState, setVoiceState] = useState<Awaited<ReturnType<typeof voiceCheck>>>(null);
  useEffect(() => {
    let live = true;
    if (value.voice) void voiceCheck().then((s) => live && setVoiceState(s));
    return () => {
      live = false;
    };
  }, [value.voice]);
  // Las voces armadas pueden terminar de bajar con Ajustes abierto.
  const [packs, setPacks] = useState(voicePacks);
  useEffect(() => {
    let live = true;
    if (value.voice) void voicePacksLoaded().then(() => live && setPacks(voicePacks()));
    return () => {
      live = false;
    };
  }, [value.voice]);
  // Con todas las frases en voces armadas, la voz del celular no se usa: sus avisos no van.
  const device = packs !== 'todas';
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-body settings" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
        <h2>Ajustes</h2>

        <h3>Aspecto</h3>
        <div className="setting">
          <span className="setting-label">Cartas</span>
          <div className="seg seg-wrap" role="group" aria-label="Mazo">
            {decks.map((d) => (
              <button
                key={d.id}
                type="button"
                className={deck === d.id ? 'on' : ''}
                onClick={() => onPrefs({ ...prefs, cardStyle: d.id as CardStyle })}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>
        <CardStyleContext.Provider value={deck}>
          <div className="style-preview" aria-hidden="true">
            {(['1-espada', '7-oro', '11-copa', '12-basto'] as const).map((id) => (
              <CardView key={id} id={id} size="table" />
            ))}
          </div>
        </CardStyleContext.Provider>
        <div className="setting">
          <span className="setting-label">
            Mazo <small>(qué cartas ya salieron)</small>
          </span>
          <div className="seg" role="group" aria-label="Mostrar el mazo">
            {DECK.map(([v, label]) => (
              <button key={v} type="button" className={prefs.deckView === v ? 'on' : ''} onClick={() => onPrefs({ ...prefs, deckView: v })}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <h3>Juego</h3>
        <div className="setting">
          <label className="check">
            <input
              type="checkbox"
              checked={prefs.confirmPlay}
              onChange={(e) => onPrefs({ ...prefs, confirmPlay: e.target.checked })}
            />
            <span>Confirmar antes de tirar</span>
          </label>
        </div>
        <p className="hint">
          {prefs.confirmPlay
            ? 'El primer toque marca la carta; se tira con el botón o tocándola de nuevo.'
            : 'La carta se tira apenas la tocás.'}
        </p>
        <div className="setting">
          <label className="check">
            <input type="checkbox" checked={prefs.tips} onChange={(e) => onPrefs({ ...prefs, tips: e.target.checked })} />
            <span>Consejos</span>
          </label>
        </div>
        <p className="hint">Contra la compu en truco normal (1 contra 1): te sugiere qué tirar o cantar y por qué.</p>
        <div className="setting">
          <span className="setting-label">Orden del pozo</span>
          <div className="seg" role="group" aria-label="Orden del pozo">
            <button
              type="button"
              className={prefs.poolOrder === 'palo' ? 'on' : ''}
              onClick={() => onPrefs({ ...prefs, poolOrder: 'palo' })}
            >
              Por palo
            </button>
            <button
              type="button"
              className={prefs.poolOrder === 'fuerza' ? 'on' : ''}
              onClick={() => onPrefs({ ...prefs, poolOrder: 'fuerza' })}
            >
              Por fuerza
            </button>
          </div>
        </div>

        <h3>Sonido</h3>

        <div className="setting">
          <label className="check">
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
          <label className="check">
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
          <label className="check">
            <input type="checkbox" checked={value.voice} onChange={(e) => set({ voice: e.target.checked })} />
            <span>Voz en los cantos</span>
          </label>
          <button type="button" disabled={!value.voice} onClick={() => speak('¡Quiero retruco!', 1, value.sfxVolume)}>
            Probar
          </button>
        </div>
        <p className="hint">
          {packs === 'todas'
            ? 'Los cantos tienen voces propias del juego.'
            : packs === 'algunas'
              ? 'Los cantos tienen voces propias del juego (si falta alguna frase, se usa la de tu dispositivo).'
              : 'La voz es la de tu dispositivo: según el celular o navegador puede sonar robótica.'}
        </p>
        {value.voice && device && voiceState === 'sin-espanol' && (
          <p className="hint" role="status">
            Tu celular no tiene la voz en español instalada. Bajala en los ajustes del celular, en "Texto a voz" (en
            Samsung: Administración general › Salida de texto a voz).
          </p>
        )}
        {value.voice && device && voiceState === 'sin-motor' && (
          <p className="hint" role="status">
            No arranca la voz del celular. Fijate en los ajustes del celular, en "Texto a voz", que haya un motor elegido.
          </p>
        )}

        <div className="setting">
          <label className="check">
            <input type="checkbox" checked={value.muted} onChange={(e) => set({ muted: e.target.checked })} />
            <span>Silenciar todo</span>
          </label>
        </div>

        {TEST_BUILD && (
          <div className="setting">
            <label className="check">
              <input type="checkbox" checked={!!prefs.liviano} onChange={(e) => onPrefs({ ...prefs, liviano: e.target.checked })} />
              <span>Prueba: efectos livianos (sin texturas, sombras ni animaciones)</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
