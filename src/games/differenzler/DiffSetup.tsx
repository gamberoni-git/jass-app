import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { DiffConfig, TrumpRule } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';

export interface DiffSetupValue { style: DeckStyle; config: DiffConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function DiffSetup({ value, onChange, onStart, onBack }: { value: DiffSetupValue; onChange: (v: DiffSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<DiffConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel] as [AiLevel, AiLevel, AiLevel]; a[i] = l; set({ aiLevel: a }); };
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Differenzler</h2>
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
        <h3>Computerspieler</h3>
        {([['Gegenüber', 1], ['Rechts', 0], ['Links', 2]] as [string, number][]).map(([label, i]) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => <button key={l} className={config.aiLevel[i] === l ? 'on' : ''} onClick={() => level(i, l)}>{LEVEL_NAMES[l]}</button>)}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Trumpf</h3>
        <div className="seg small">
          {([['aufdecken', 'Letzte Karte des Gebers'], ['reihum', 'Reihum'], ['zufall', 'Zufällig']] as [TrumpRule, string][]).map(([k, l]) => (
            <button key={k} className={config.trumpRule === k ? 'on' : ''} onClick={() => set({ trumpRule: k })}>{l}</button>
          ))}
        </div>
      </section>
      <section>
        <h3>Ansage und Wertung</h3>
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} value={config.rounds} onChange={(e) => set({ rounds: num(e.target.value, 1) })} /></div>
        <label className="check"><input type="checkbox" checked={config.openPredictions} onChange={(e) => set({ openPredictions: e.target.checked })} /> Offene Ansage (alle sehen die Ansagen sofort)</label>
        <div className="row"><span>Bonus bei exakter Ansage (0 = aus)</span><input className="num" type="number" min={0} value={config.exactBonus} onChange={(e) => set({ exactBonus: num(e.target.value, 0) })} /></div>
        <div className="row"><span>Matchprämie (0 = aus)</span><input className="num" type="number" min={0} value={config.matchBonus} onChange={(e) => set({ matchBonus: num(e.target.value, 0) })} /></div>
        <label className="check"><input type="checkbox" checked={config.weis} onChange={(e) => set({ weis: e.target.checked })} /> Weis und Stöck zählen</label>
      </section>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
