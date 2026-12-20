import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel, SchieberConfig } from './state';
import { MULT_ALL1, MULT_CLASSIC } from './state';
import { MODE_KEYS } from './rules';
import { LEVEL_NAMES, modeKeyLabel } from './labels';

const num = (v: string, min: number) => { const n = Number(v.replace(',', '.')); return Number.isFinite(n) && n >= min ? n : min; };
import { CardView } from '../../ui/CardView';

export interface SetupValue {
  style: DeckStyle;
  config: SchieberConfig;
}

export function SchieberSetup({ value, onChange, onStart, onBack }: { value: SetupValue; onChange: (v: SetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<SchieberConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => {
    const a = [...config.aiLevel] as [AiLevel, AiLevel, AiLevel];
    a[i] = l;
    set({ aiLevel: a });
  };
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Schieber</h2>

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
        {[['Partner (gegenüber)', 1], ['Gegner rechts', 0], ['Gegner links', 2]].map(([label, i]) => (
          <div className="row" key={label as string}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => (
                <button key={l} className={config.aiLevel[i as number] === l ? 'on' : ''} onClick={() => level(i as number, l)}>{LEVEL_NAMES[l]}</button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section>
        <h3>Spielende</h3>
        <div className="seg small">
          <button className={config.endBy === 'points' ? 'on' : ''} onClick={() => set({ endBy: 'points' })}>Zielpunkte</button>
          <button className={config.endBy === 'rounds' ? 'on' : ''} onClick={() => set({ endBy: 'rounds' })}>Anzahl Runden</button>
        </div>
        {config.endBy === 'points' ? (
          <div className="row">
            <div className="seg small">
              {[1000, 1500, 2500, 5000].map((t) => (
                <button key={t} className={config.target === t ? 'on' : ''} onClick={() => set({ target: t })}>{t}</button>
              ))}
            </div>
            <input className="num" type="number" inputMode="numeric" min={1} value={config.target} onChange={(e) => set({ target: num(e.target.value, 1) })} aria-label="Zielpunkte" />
          </div>
        ) : (
          <div className="row">
            <span>Runden (Spiele)</span>
            <input className="num" type="number" inputMode="numeric" min={1} value={config.rounds} onChange={(e) => set({ rounds: Math.round(num(e.target.value, 1)) })} aria-label="Anzahl Runden" />
          </div>
        )}
      </section>

      <section>
        <h3>Spielarten</h3>
        <label className="check"><input type="checkbox" checked={config.slalom} onChange={(e) => set({ slalom: e.target.checked })} /> Slalom (Obenabe/Undenufe abwechselnd pro Stich, wer ausspielt bestimmt den Anfang)</label>
        <label className="check"><input type="checkbox" checked={config.misere} onChange={(e) => set({ misere: e.target.checked })} /> Misère (möglichst wenig Punkte machen)</label>
      </section>

      <section>
        <h3>Multiplikatoren</h3>
        <div className="seg small">
          <button onClick={() => set({ multipliers: MULT_ALL1 })}>Alle ×1</button>
          <button onClick={() => set({ multipliers: MULT_CLASSIC })}>Klassisch</button>
        </div>
        <div className="mult-grid">
          {MODE_KEYS.filter((k) => (k !== 'slalom' || config.slalom) && (k !== 'misere' || config.misere)).map((k) => (
            <label key={k}>
              <span>{modeKeyLabel(k, style)}</span>
              <input className="num" type="number" inputMode="decimal" min={0.5} step={0.5} value={config.multipliers[k]} onChange={(e) => set({ multipliers: { ...config.multipliers, [k]: num(e.target.value, 0.5) } })} />
            </label>
          ))}
        </div>
      </section>

      <section>
        <h3>Match</h3>
        <div className="row">
          <span>Matchprämie (Match = 157 + Prämie)</span>
          <input className="num" type="number" inputMode="numeric" min={0} value={config.matchBonus} onChange={(e) => set({ matchBonus: Math.round(num(e.target.value, 0)) })} aria-label="Matchprämie" />
        </div>
        <p className="hint">Match zählt {157 + config.matchBonus} Punkte.</p>
      </section>

      <section>
        <h3>Weis</h3>
        <label className="check"><input type="checkbox" checked={config.weis} onChange={(e) => set({ weis: e.target.checked })} /> Weisen erlaubt</label>
        <label className="check"><input type="checkbox" checked={config.vierBuurNell} disabled={!config.weis} onChange={(e) => set({ vierBuurNell: e.target.checked })} /> Vier Buure 200 / vier Nell 150</label>
      </section>

      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
