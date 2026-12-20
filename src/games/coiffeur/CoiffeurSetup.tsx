import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { CoiffeurConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { columnLabel } from './labels';
import { CardView } from '../../ui/CardView';

export interface CoiffeurSetupValue { style: DeckStyle; config: CoiffeurConfig }

const num = (v: string, min: number) => { const n = Number(v.replace(',', '.')); return Number.isFinite(n) && n >= min ? n : min; };

export function CoiffeurSetup({ value, onChange, onStart, onBack }: { value: CoiffeurSetupValue; onChange: (v: CoiffeurSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<CoiffeurConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel] as [AiLevel, AiLevel, AiLevel]; a[i] = l; set({ aiLevel: a }); };
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Coiffeur</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: 'R', rank: 14 }} style={s} width={40} />
              {s === 'de' ? 'Deutsch' : 'Französisch'}
            </button>
          ))}
        </div>
        <DeArtPicker style={style} />
        <PlayerNamesEditor />
      </section>
      <section>
        <h3>Computerspieler</h3>
        {([['Partner (gegenüber)', 1], ['Gegner rechts', 0], ['Gegner links', 2]] as [string, number][]).map(([label, i]) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => (
                <button key={l} className={config.aiLevel[i] === l ? 'on' : ''} onClick={() => level(i, l)}>{LEVEL_NAMES[l]}</button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Spalten und Multiplikatoren</h3>
        <div className="mult-grid">
          {config.columns.map((c, i) => (
            <label key={c.id}>
              <input type="checkbox" checked={c.enabled} onChange={(e) => set({ columns: config.columns.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)) })} />
              <span>{columnLabel(c.id, style)}</span>
              <input className="num" type="number" inputMode="decimal" min={0.5} step={0.5} value={c.mult} onChange={(e) => set({ columns: config.columns.map((x, j) => (j === i ? { ...x, mult: num(e.target.value, 0.5) } : x)) })} />
            </label>
          ))}
        </div>
        <p className="hint">Joker: frei wählbar als Farbe, Obenabe oder Undenufe. Slalom: wer ansagt, bestimmt den Anfang. Coiffeur 5/4: 5 Stiche Obenabe, dann 4 Undenufe (oder umgekehrt).</p>
      </section>
      <section>
        <h3>Punkte</h3>
        <div className="row"><span>Matchprämie (Match = 157 + Prämie)</span><input className="num" type="number" min={0} value={config.matchBonus} onChange={(e) => set({ matchBonus: Math.round(num(e.target.value, 0)) })} /></div>
        <div className="row"><span>Konter-Match Bonus (0 = aus)</span><input className="num" type="number" min={0} value={config.konterBonus} onChange={(e) => set({ konterBonus: Math.round(num(e.target.value, 0)) })} /></div>
        <label className="check"><input type="checkbox" checked={config.roundTens} onChange={(e) => set({ roundTens: e.target.checked })} /> In Zehnern zählen (52 → 5, Match 257 → 25)</label>
      </section>
      <section>
        <h3>Weis</h3>
        <label className="check"><input type="checkbox" checked={config.weis} onChange={(e) => set({ weis: e.target.checked })} /> Weis und Stöck zählen (nur fürs ansagende Team)</label>
      </section>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
