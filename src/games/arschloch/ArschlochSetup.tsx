import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import { seatNames } from '../../ui/seats';
import type { ArConfig } from './state';

export function ArschlochSetup({ value, onChange, onStart, onBack }: SetupProps<ArConfig>) {
  const { style, config } = value;
  const set = (c: Partial<ArConfig>) => onChange({ style, config: { ...config, ...c } });
  const names = seatNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Arschlöchle</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} sample={() => ({ suit: 'E', rank: 14 })} manyNames />
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([4, 5, 6, 7] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
        </div>
        <LevelRows rows={names.slice(1).map((label, i) => [label, i])} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} max={50} value={config.rounds} onChange={(e) => set({ rounds: intInput(e.target.value, 1) })} /></div>
        <p className="muted">Punkte nach Rang: König {config.players - 1}, … , Arschloch 0.</p>
      </section>
      <section>
        <h3>Varianten</h3>
        <label className="check"><input type="checkbox" checked={config.bomb} onChange={(e) => set({ bomb: e.target.checked })} /> Bombe: 4 gleiche Karten schlagen jederzeit alles</label>
        <label className="check"><input type="checkbox" checked={config.staegele} onChange={(e) => set({ staegele: e.target.checked })} /> Stägele: genau den nächsthöheren Wert legen</label>
        <label className="check"><input type="checkbox" checked={config.sixHigh} onChange={(e) => set({ sixHigh: e.target.checked })} /> Sechs ist die beste (höher als das Ass)</label>
      </section>
      <p className="muted">Einzelne Karten oder mehrere gleiche legen, die anderen müssen gleich viele höhere legen oder passen. Wer zuerst keine Karten mehr hat, ist König, der Letzte das Arschloch. Vor der nächsten Runde gibt das Arschloch dem König seine 2 besten Karten, das Vize-Arschloch dem Vizekönig die beste.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
