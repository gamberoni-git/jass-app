import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { PandurConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { pandurNames } from './PandurTable';

export interface PandurSetupValue { style: DeckStyle; config: PandurConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function PandurSetup({ value, onChange, onStart, onBack }: { value: PandurSetupValue; onChange: (v: PandurSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<PandurConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = pandurNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Pandur</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: 'R', rank: 14 }} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
            </button>
          ))}
        </div>
        <DeArtPicker style={style} />
        <PlayerNamesEditor />
      </section>
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          <button className={config.players === 3 ? 'on' : ''} onClick={() => set({ players: 3 })}>3 Spieler</button>
          <button className={config.players === 4 ? 'on' : ''} onClick={() => set({ players: 4 })}>4 Spieler (Geber setzt aus)</button>
        </div>
        {names.slice(1).map((label, i) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => <button key={l} className={(config.aiLevel[i] ?? 2) === l ? 'on' : ''} onClick={() => level(i, l)}>{LEVEL_NAMES[l]}</button>)}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Steigern</h3>
        <div className="row"><span>Mindestgebot</span><input className="num" type="number" min={0} step={10} value={config.minBid} onChange={(e) => set({ minBid: num(e.target.value, 0) })} /></div>
        <div className="row"><span>Mindestens höher um</span><input className="num" type="number" min={1} value={config.bidStep} onChange={(e) => set({ bidStep: num(e.target.value, 1) })} /></div>
        <label className="check"><input type="checkbox" checked={config.obenUnden} onChange={(e) => set({ obenUnden: e.target.checked })} /> Obenabe und Undenufe bei Zahlengeboten</label>
      </section>
      <section>
        <h3>Ziel</h3>
        <div className="row"><span>Schreibpunkte</span>
          <div className="seg small">
            {[15, 17, 21].map((v) => <button key={v} className={config.target === v ? 'on' : ''} onClick={() => set({ target: v })}>{v}</button>)}
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={config.elimination} onChange={(e) => set({ elimination: e.target.checked })} /> Um alle Ränge spielen (sonst Schluss, sobald jemand das Ziel erreicht)</label>
      </section>
      <p className="muted">24 Karten (ohne 6, 7, 8), 8 pro Spieler. Wer am höchsten steigert, spielt allein gegen die anderen. Schafft er sein Gebot nicht, erben die anderen die Schreibpunkte – damit kann man das Ziel aber nicht erreichen.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
