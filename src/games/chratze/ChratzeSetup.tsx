import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import { seatNames } from '../../ui/seats';
import type { ChConfig } from './state';
import { ANTE } from './state';

export function ChratzeSetup({ value, onChange, onStart, onBack }: SetupProps<ChConfig>) {
  const { style, config } = value;
  const set = (c: Partial<ChConfig>) => onChange({ style, config: { ...config, ...c } });
  const names = seatNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Chratze</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} sample={() => ({ suit: 'S', rank: 14 })} manyNames />
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([2, 3, 4, 5, 6, 7] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
        </div>
        <LevelRows rows={names.slice(1).map((label, i) => [label, i])} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} max={60} value={config.rounds} onChange={(e) => set({ rounds: intInput(e.target.value, 1) })} /></div>
        <p className="muted">Ist der Topf leer, zahlt jeder {ANTE} Marken ein. Wer am Schluss am meisten Marken hat, gewinnt.</p>
      </section>
      <p className="muted">Je 4 Karten, die nächste Karte bestimmt den Trumpf. Reihum „Chratze“ (mindestens 2 Stiche), „Mitgo“ (mindestens 1 Stich) oder „Weg“. Danach darf jeder einmal Karten mit dem Stapel tauschen, die Trumpf-6 gegen die offene Karte. Farbe bedienen, sonst trumpfen. Der erfolgreiche Chratzer bekommt ⅔ des Topfs (mit 4 Stichen alles), die anderen Erfolgreichen teilen ⅓. Wer sein Ziel verfehlt, zahlt in den Topf – der Chratzer doppelt.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
