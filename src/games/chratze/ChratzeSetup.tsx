import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { ChConfig } from './state';
import { ANTE } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { chNames } from './ChratzeTable';

export interface ChSetupValue { style: DeckStyle; config: ChConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function ChratzeSetup({ value, onChange, onStart, onBack }: { value: ChSetupValue; onChange: (v: ChSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<ChConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = chNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Chratze</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: 'S', rank: 14 }} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
            </button>
          ))}
        </div>
        <DeArtPicker style={style} />
        <PlayerNamesEditor many />
      </section>
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([2, 3, 4, 5, 6, 7] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
        </div>
        {names.slice(1).map((label, i) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => <button key={l} className={(config.aiLevel[i] ?? 2) === l ? 'on' : ''} onClick={() => level(i, l)}>{LEVEL_NAMES[l]}</button>)}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} max={60} value={config.rounds} onChange={(e) => set({ rounds: num(e.target.value, 1) })} /></div>
        <p className="muted">Ist der Topf leer, zahlt jeder {ANTE} Marken ein. Wer am Schluss am meisten Marken hat, gewinnt.</p>
      </section>
      <p className="muted">Je 4 Karten, die nächste Karte bestimmt den Trumpf. Reihum „Chratze“ (mindestens 2 Stiche), „Mitgo“ (mindestens 1 Stich) oder „Weg“. Danach darf jeder einmal Karten mit dem Stapel tauschen, die Trumpf-6 gegen die offene Karte. Farbe bedienen, sonst trumpfen. Der erfolgreiche Chratzer bekommt ⅔ des Topfs (mit 4 Stichen alles), die anderen Erfolgreichen teilen ⅓. Wer sein Ziel verfehlt, zahlt in den Topf – der Chratzer doppelt.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
