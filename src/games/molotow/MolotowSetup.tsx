import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { MolotowConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { molotowNames } from './MolotowTable';

export interface MolotowSetupValue { style: DeckStyle; config: MolotowConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function MolotowSetup({ value, onChange, onStart, onBack }: { value: MolotowSetupValue; onChange: (v: MolotowSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<MolotowConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = molotowNames(config.players);
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Molotow</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: 'R', rank: 14 }} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
            </button>
          ))}
        </div>
        <DeArtPicker style={style} />
        <PlayerNamesEditor many />
      </section>
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([3, 4, 5, 6] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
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
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} max={30} value={config.rounds} onChange={(e) => set({ rounds: num(e.target.value, 1) })} /></div>
        <div className="seg small">
          <button className={!config.striche ? 'on' : ''} onClick={() => set({ striche: false })}>Punkte</button>
          <button className={config.striche ? 'on' : ''} onClick={() => set({ striche: true })}>Strich-Molotow</button>
        </div>
        {config.striche ? (
          <p className="muted">Pro Runde zählen nur die Stichpunkte: die zwei Tiefsten (bei 3 Spielern der Tiefste) bekommen je einen Strich. Wer über 100 Punkte macht, gibt allen anderen einen Strich; wer alle Stiche macht, bekommt 3 Striche. Bei Gleichstand an der Grenze bekommt keiner der Gleichen den Strich. Wer am Schluss die meisten Striche hat, gewinnt.</p>
        ) : (<>
        <div className="row"><span>Weis</span>
          <div className="seg small">
            <button className={config.weis === 'alle' ? 'on' : ''} onClick={() => set({ weis: 'alle' })}>Weis und Stöck (minus)</button>
            <button className={config.weis === 'nurStoeck' ? 'on' : ''} onClick={() => set({ weis: 'nurStoeck' })}>Nur Stöck</button>
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={config.tischweis} onChange={(e) => set({ tischweis: e.target.checked })} /> Tischweis (Weis im Stich zählt plus für den Stichgewinner)</label>
        <label className="check"><input type="checkbox" checked={config.tens} onChange={(e) => set({ tens: e.target.checked })} /> Nur Zehner schreiben (52 → 5)</label>
        </>)}
      </section>
      <p className="muted">Jeder spielt für sich, wer am Schluss am wenigsten Punkte hat (bzw. die meisten Striche), gewinnt. Jede Runde beginnt Obenabe; wer zuerst nicht bedienen kann, bestimmt mit seiner Karte den Trumpf ab dem nächsten Stich.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
