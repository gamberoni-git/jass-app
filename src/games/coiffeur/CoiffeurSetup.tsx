import { decimalInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import type { CoiffeurConfig } from './state';
import { columnLabel } from './labels';

export function CoiffeurSetup({ value, onChange, onStart, onBack }: SetupProps<CoiffeurConfig>) {
  const { style, config } = value;
  const set = (c: Partial<CoiffeurConfig>) => onChange({ style, config: { ...config, ...c } });
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Coiffeur</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} />
      <section>
        <h3>Computerspieler</h3>
        <LevelRows rows={[['Partner (gegenüber)', 1], ['Gegner rechts', 0], ['Gegner links', 2]]} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Spalten und Multiplikatoren</h3>
        <div className="mult-grid">
          {config.columns.map((c, i) => (
            <label key={c.id}>
              <input type="checkbox" checked={c.enabled} onChange={(e) => set({ columns: config.columns.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)) })} />
              <span>{columnLabel(c.id, style)}</span>
              <input className="num" type="number" inputMode="decimal" min={0.5} step={0.5} value={c.mult} onChange={(e) => set({ columns: config.columns.map((x, j) => (j === i ? { ...x, mult: decimalInput(e.target.value, 0.5) } : x)) })} />
            </label>
          ))}
        </div>
        <p className="hint">Joker: frei wählbar als Farbe, Obenabe oder Undenufe. Slalom: wer ansagt, bestimmt den Anfang. Coiffeur 5/4: 5 Stiche Obenabe, dann 4 Undenufe (oder umgekehrt).</p>
      </section>
      <section>
        <h3>Punkte</h3>
        <div className="row"><span>Matchprämie (Match = 157 + Prämie)</span><input className="num" type="number" min={0} value={config.matchBonus} onChange={(e) => set({ matchBonus: Math.round(decimalInput(e.target.value, 0)) })} /></div>
        <div className="row"><span>Konter-Match Bonus (0 = aus)</span><input className="num" type="number" min={0} value={config.konterBonus} onChange={(e) => set({ konterBonus: Math.round(decimalInput(e.target.value, 0)) })} /></div>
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
