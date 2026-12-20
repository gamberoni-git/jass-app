import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { SchellenConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { schellenNames } from './SchellenTable';

export interface SchellenSetupValue { style: DeckStyle; config: SchellenConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function SchellenSetup({ value, onChange, onStart, onBack }: { value: SchellenSetupValue; onChange: (v: SchellenSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<SchellenConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = schellenNames(config.players);
  const S = style === 'de' ? 'Schelle' : 'Herz';
  const SS = style === 'de' ? 'Schellen' : 'Herz';
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>{style === 'de' ? 'Schellenjass' : 'Herzjass'}</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: s === 'de' ? 'S' : 'R', rank: 14 }} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
            </button>
          ))}
        </div>
        <DeArtPicker style={style} />
        <PlayerNamesEditor many />
      </section>
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([3, 4, 5] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
        </div>
        <p className="muted">{config.players === 3 ? 'Je 12 Karten.' : config.players === 5 ? `Je 7 Karten, ${style === 'de' ? 'Schilten' : 'Schaufel'}-7 wird weggelassen.` : 'Je 9 Karten.'}</p>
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
        <h3>Spielende</h3>
        <div className="seg small">
          <button className={config.endBy === 'rounds' ? 'on' : ''} onClick={() => set({ endBy: 'rounds' })}>Anzahl Runden</button>
          <button className={config.endBy === 'points' ? 'on' : ''} onClick={() => set({ endBy: 'points' })}>Punktelimit</button>
          <button className={config.endBy === 'striche' ? 'on' : ''} onClick={() => set({ endBy: 'striche' })}>Striche</button>
        </div>
        {config.endBy === 'rounds' && <div className="row"><span>Runden</span><input className="num" type="number" min={1} max={30} value={config.rounds} onChange={(e) => set({ rounds: num(e.target.value, 1) })} /></div>}
        {config.endBy === 'points' && <div className="row"><span>Ende, sobald jemand erreicht</span><input className="num" type="number" min={5} max={200} value={config.pointLimit} onChange={(e) => set({ pointLimit: num(e.target.value, 5) })} /></div>}
        {config.endBy === 'striche' && (
          <>
            <div className="row"><span>Striche bis „raus“</span><input className="num" type="number" min={2} max={20} value={config.strokeTarget} onChange={(e) => set({ strokeTarget: num(e.target.value, 2) })} /></div>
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
