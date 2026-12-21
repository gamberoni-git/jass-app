import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import { seatNames } from '../../ui/seats';
import type { HandjassConfig } from './state';

export function HandjassSetup({ value, onChange, onStart, onBack }: SetupProps<HandjassConfig>) {
  const { style, config } = value;
  const set = (c: Partial<HandjassConfig>) => onChange({ style, config: { ...config, ...c } });
  const names = seatNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Handjass</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} />
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          <button className={config.players === 4 ? 'on' : ''} onClick={() => set({ players: 4 })}>4 Spieler</button>
          <button className={config.players === 3 ? 'on' : ''} onClick={() => set({ players: 3 })}>3 Spieler (mit blinder Hand)</button>
        </div>
        <LevelRows rows={names.slice(1).map((label, i) => [label, i])} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Ziel (Striche)</span>
          <div className="seg small">
            {[5, 7, 9].map((v) => <button key={v} className={config.target === v ? 'on' : ''} onClick={() => set({ target: v })}>{v}</button>)}
          </div>
        </div>
        <div className="row"><span>Kartoffel unter</span><input className="num" type="number" min={0} value={config.potatoLimit} onChange={(e) => set({ potatoLimit: intInput(e.target.value, 0) })} /></div>
        <label className="check"><input type="checkbox" checked={config.allowDrop} onChange={(e) => set({ allowDrop: e.target.checked })} /> Aussteigen erlaubt</label>
      </section>
      <p className="muted">Jeder spielt für sich. Die zwei Besten bekommen einen Strich, wer unter {config.potatoLimit} Punkten bleibt, eine Kartoffel (−1). Wer {config.target} Striche hat, ist fertig – der Letzte verliert.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
