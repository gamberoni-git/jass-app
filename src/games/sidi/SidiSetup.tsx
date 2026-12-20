import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { SidiConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';

export interface SidiSetupValue { style: DeckStyle; config: SidiConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function SidiSetup({ value, onChange, onStart, onBack }: { value: SidiSetupValue; onChange: (v: SidiSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<SidiConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel] as [AiLevel, AiLevel, AiLevel]; a[i] = l; set({ aiLevel: a }); };
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Sidi Barani</h2>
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
        {([['Partner', 1], ['Rechts', 0], ['Links', 2]] as [string, number][]).map(([label, i]) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => <button key={l} className={config.aiLevel[i] === l ? 'on' : ''} onClick={() => level(i, l)}>{LEVEL_NAMES[l]}</button>)}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Reizen</h3>
        <div className="row"><span>Mindestgebot</span><input className="num" type="number" min={0} step={5} value={config.minBid} onChange={(e) => set({ minBid: num(e.target.value, 0) })} /></div>
        <div className="row"><span>Schritte</span><input className="num" type="number" min={1} value={config.bidStep} onChange={(e) => set({ bidStep: num(e.target.value, 1) })} /></div>
        <label className="check"><input type="checkbox" checked={config.obenUnden} onChange={(e) => set({ obenUnden: e.target.checked })} /> Obenabe und Undenufe erlaubt</label>
        <label className="check"><input type="checkbox" checked={config.doubling} onChange={(e) => set({ doubling: e.target.checked })} /> Doppeln (×2) und Kontern (×4)</label>
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Ziel</span>
          <div className="seg small">
            {[1500, 2000].map((v) => <button key={v} className={config.target === v ? 'on' : ''} onClick={() => set({ target: v })}>{v}</button>)}
            <input className="num" type="number" min={100} step={100} value={config.target} onChange={(e) => set({ target: num(e.target.value, 100) })} />
          </div>
        </div>
        <div className="row"><span>Match</span>
          <div className="seg small">
            {([157, 257] as const).map((v) => <button key={v} className={config.matchTotal === v ? 'on' : ''} onClick={() => set({ matchTotal: v })}>{v}</button>)}
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={config.weis} onChange={(e) => set({ weis: e.target.checked })} /> Weis und Stöck (zählen extra, nicht fürs Gebot)</label>
      </section>
      <p className="muted">Geboten wird eine Punktzahl mit Trumpf. Wer das höchste Gebot macht, bestimmt den Trumpf und spielt aus. Erreicht sein Team die Punkte, schreibt es das Gebot zusätzlich, sonst schreiben es die Gegner.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
