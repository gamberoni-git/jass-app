import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import { seatNames } from '../../ui/seats';
import type { PandurConfig } from './state';

export function PandurSetup({ value, onChange, onStart, onBack }: SetupProps<PandurConfig>) {
  const { style, config } = value;
  const set = (c: Partial<PandurConfig>) => onChange({ style, config: { ...config, ...c } });
  const names = seatNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Pandur</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} />
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          <button className={config.players === 3 ? 'on' : ''} onClick={() => set({ players: 3 })}>3 Spieler</button>
          <button className={config.players === 4 ? 'on' : ''} onClick={() => set({ players: 4 })}>4 Spieler (Geber setzt aus)</button>
        </div>
        <LevelRows rows={names.slice(1).map((label, i) => [label, i])} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Steigern</h3>
        <div className="row"><span>Mindestgebot</span><input className="num" type="number" min={0} step={10} value={config.minBid} onChange={(e) => set({ minBid: intInput(e.target.value, 0) })} /></div>
        <div className="row"><span>Mindestens höher um</span><input className="num" type="number" min={1} value={config.bidStep} onChange={(e) => set({ bidStep: intInput(e.target.value, 1) })} /></div>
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
