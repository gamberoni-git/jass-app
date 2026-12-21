import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import { seatNames } from '../../ui/seats';
import type { SchellenConfig } from './state';

export function SchellenSetup({ value, onChange, onStart, onBack }: SetupProps<SchellenConfig>) {
  const { style, config } = value;
  const set = (c: Partial<SchellenConfig>) => onChange({ style, config: { ...config, ...c } });
  const names = seatNames(config.players);
  const S = style === 'de' ? 'Schelle' : 'Herz';
  const SS = style === 'de' ? 'Schellen' : 'Herz';
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>{style === 'de' ? 'Schellenjass' : 'Herzjass'}</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} sample={(s) => ({ suit: s === 'de' ? 'S' : 'R', rank: 14 })} manyNames />
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([3, 4, 5] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
        </div>
        <p className="muted">{config.players === 3 ? 'Je 12 Karten.' : config.players === 5 ? `Je 7 Karten, ${style === 'de' ? 'Schilten' : 'Schaufel'}-7 wird weggelassen.` : 'Je 9 Karten.'}</p>
        <LevelRows rows={names.slice(1).map((label, i) => [label, i])} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Spielende</h3>
        <div className="seg small">
          <button className={config.endBy === 'rounds' ? 'on' : ''} onClick={() => set({ endBy: 'rounds' })}>Anzahl Runden</button>
          <button className={config.endBy === 'points' ? 'on' : ''} onClick={() => set({ endBy: 'points' })}>Punktelimit</button>
          <button className={config.endBy === 'striche' ? 'on' : ''} onClick={() => set({ endBy: 'striche' })}>Striche</button>
        </div>
        {config.endBy === 'rounds' && <div className="row"><span>Runden</span><input className="num" type="number" min={1} max={30} value={config.rounds} onChange={(e) => set({ rounds: intInput(e.target.value, 1) })} /></div>}
        {config.endBy === 'points' && <div className="row"><span>Ende, sobald jemand erreicht</span><input className="num" type="number" min={5} max={200} value={config.pointLimit} onChange={(e) => set({ pointLimit: intInput(e.target.value, 5) })} /></div>}
        {config.endBy === 'striche' && (
          <>
            <div className="row"><span>Striche bis „raus“</span><input className="num" type="number" min={2} max={20} value={config.strokeTarget} onChange={(e) => set({ strokeTarget: intInput(e.target.value, 2) })} /></div>
            <p className="muted">Pro Runde gibt es Spieler−1 Striche: wer am meisten {SS} hat, bekommt keinen. Wer die Strichzahl erreicht, ist raus (sicher). Der Letzte verliert.</p>
          </>
        )}
      </section>
      <section>
        <h3>Optionen</h3>
        {config.endBy !== 'striche' && <label className="check"><input type="checkbox" checked={config.turiMinus} onChange={(e) => set({ turiMinus: e.target.checked })} /> Turi: −9 für den Spieler (statt +9 für alle anderen)</label>}
        <label className="check"><input type="checkbox" checked={config.noSchellenFirstTrick} onChange={(e) => set({ noSchellenFirstTrick: e.target.checked })} /> Im ersten Stich keine {S} abwerfen (wenn möglich)</label>
      </section>
      <p className="muted">Obenabe ohne Trumpf und ohne Weis, jeder für sich, Farbe bedienen. Jede{style === 'de' ? ' Schelle' : 's Herz'} im Stich zählt 1 Punkt, wenig ist gut. Wer alle 9 holt (Turi), dreht den Spiess um.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
