import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { HoseConfig } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';
import { hoseNames } from './HoseTable';

export interface HoseSetupValue { style: DeckStyle; config: HoseConfig }

export function HoseSetup({ value, onChange, onStart, onBack }: { value: HoseSetupValue; onChange: (v: HoseSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<HoseConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel]; a[i] = l; set({ aiLevel: a }); };
  const names = hoseNames(config.players);
  const opt = (k: keyof HoseConfig, label: string) => (
    <label className="check"><input type="checkbox" checked={config[k] as boolean} onChange={(e) => set({ [k]: e.target.checked } as Partial<HoseConfig>)} /> {label}</label>
  );
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Hose abe</h2>
      <section>
        <h3>Karten</h3>
        <div className="seg">
          {(['de', 'fr'] as DeckStyle[]).map((s) => (
            <button key={s} className={style === s ? 'on' : ''} onClick={() => onChange({ style: s, config })}>
              <CardView card={{ suit: 'H', rank: 14 }} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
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
        <h3>Varianten</h3>
        {opt('fire', 'Füür im Dach: drei Asse – alle anderen verlieren einen Einsatz')}
        {opt('knockFrom2', 'Klopfen erst ab dem 2. Umgang')}
        {opt('swap3Knock', 'Alle 3 Karten tauschen zählt als Klopfen')}
        {opt('under21', 'Alle unter 21 zahlen (sonst nur der Tiefste)')}
        {opt('loch', 'Loch: 11 Punkte oder weniger zahlt immer')}
        {opt('knockerDouble', 'Wer klopft und verliert, zahlt doppelt')}
      </section>
      <p className="muted">Jeder hat 3 Karten, 3 liegen offen in der Mitte. Reihum 1 oder alle 3 Karten tauschen oder klopfen – danach hat jeder andere noch einen Zug. Gezählt wird die beste Farbe (6–9 Augen, 10 bis König 10, Ass 11), ein Drilling zählt 30,5, Ass mit zwei Bildern der gleichen Farbe ist die „Hose abe“ (31) und beendet die Runde sofort. Der Tiefste verliert einen von 3 Einsätzen; wer keinen mehr hat, schwimmt – nochmals Letzter heisst raus.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
