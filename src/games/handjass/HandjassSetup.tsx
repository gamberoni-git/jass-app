import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { HandjassConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { handjassNames } from './HandjassTable';

export interface HandjassSetupValue { style: DeckStyle; config: HandjassConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function HandjassSetup({ value, onChange, onStart, onBack }: { value: HandjassSetupValue; onChange: (v: HandjassSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<HandjassConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = handjassNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Handjass</h2>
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
          <button className={config.players === 4 ? 'on' : ''} onClick={() => set({ players: 4 })}>4 Spieler</button>
          <button className={config.players === 3 ? 'on' : ''} onClick={() => set({ players: 3 })}>3 Spieler (mit blinder Hand)</button>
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
        <h3>Wertung</h3>
        <div className="row"><span>Ziel (Striche)</span>
          <div className="seg small">
            {[5, 7, 9].map((v) => <button key={v} className={config.target === v ? 'on' : ''} onClick={() => set({ target: v })}>{v}</button>)}
          </div>
        </div>
        <div className="row"><span>Kartoffel unter</span><input className="num" type="number" min={0} value={config.potatoLimit} onChange={(e) => set({ potatoLimit: num(e.target.value, 0) })} /></div>
        <label className="check"><input type="checkbox" checked={config.allowDrop} onChange={(e) => set({ allowDrop: e.target.checked })} /> Aussteigen erlaubt</label>
      </section>
      <p className="muted">Jeder spielt für sich. Die zwei Besten bekommen einen Strich, wer unter {config.potatoLimit} Punkten bleibt, eine Kartoffel (−1). Wer {config.target} Striche hat, ist fertig – der Letzte verliert.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
