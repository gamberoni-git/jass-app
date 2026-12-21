import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import type { SidiConfig } from './state';

export function SidiSetup({ value, onChange, onStart, onBack }: SetupProps<SidiConfig>) {
  const { style, config } = value;
  const set = (c: Partial<SidiConfig>) => onChange({ style, config: { ...config, ...c } });
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Sidi Barani</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} />
      <section>
        <h3>Computerspieler</h3>
        <LevelRows rows={[['Partner', 1], ['Rechts', 0], ['Links', 2]]} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Reizen</h3>
        <div className="row"><span>Mindestgebot</span><input className="num" type="number" min={0} step={5} value={config.minBid} onChange={(e) => set({ minBid: intInput(e.target.value, 0) })} /></div>
        <div className="row"><span>Schritte</span><input className="num" type="number" min={1} value={config.bidStep} onChange={(e) => set({ bidStep: intInput(e.target.value, 1) })} /></div>
        <label className="check"><input type="checkbox" checked={config.obenUnden} onChange={(e) => set({ obenUnden: e.target.checked })} /> Obenabe und Undenufe erlaubt</label>
        <label className="check"><input type="checkbox" checked={config.doubling} onChange={(e) => set({ doubling: e.target.checked })} /> Doppeln (×2) und Kontern (×4)</label>
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Ziel</span>
          <div className="seg small">
            {[1500, 2000].map((v) => <button key={v} className={config.target === v ? 'on' : ''} onClick={() => set({ target: v })}>{v}</button>)}
            <input className="num" type="number" min={100} step={100} value={config.target} onChange={(e) => set({ target: intInput(e.target.value, 100) })} />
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
