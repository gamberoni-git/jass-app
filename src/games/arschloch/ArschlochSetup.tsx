import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { ArConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { arNames } from './ArschlochTable';

export interface ArSetupValue { style: DeckStyle; config: ArConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function ArschlochSetup({ value, onChange, onStart, onBack }: { value: ArSetupValue; onChange: (v: ArSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<ArConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = arNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Arschlöchle</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: 'E', rank: 14 }} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
            </button>
          ))}
        </div>
        <DeArtPicker style={style} />
        <PlayerNamesEditor many />
      </section>
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([4, 5, 6, 7] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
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
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} max={50} value={config.rounds} onChange={(e) => set({ rounds: num(e.target.value, 1) })} /></div>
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
