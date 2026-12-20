import { PlayerNamesEditor } from '../../ui/PlayerNamesEditor';
import { DeArtPicker } from '../../ui/DeArtPicker';
import type { DeckStyle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { BieterConfig, WeisRule } from './state';
import { LEVEL_NAMES } from '../schieber/labels';
import { CardView } from '../../ui/CardView';

export interface BieterSetupValue { style: DeckStyle; config: BieterConfig }
const num = (v: string, min: number) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n) : min; };

export function BieterSetup({ value, onChange, onStart, onBack }: { value: BieterSetupValue; onChange: (v: BieterSetupValue) => void; onStart: () => void; onBack: () => void }) {
  const { style, config } = value;
  const set = (c: Partial<BieterConfig>) => onChange({ style, config: { ...config, ...c } });
  const level = (i: number, l: AiLevel) => { const a = [...config.aiLevel] as [AiLevel, AiLevel]; a[i] = l; set({ aiLevel: a }); };
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Bieter zu dritt</h2>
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
        <PlayerNamesEditor />
      </section>
      <section>
        <h3>Computerspieler</h3>
        {([['Rechts', 0], ['Links', 1]] as [string, number][]).map(([label, i]) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <div className="seg small">
              {([1, 2, 3] as AiLevel[]).map((l) => <button key={l} className={config.aiLevel[i] === l ? 'on' : ''} onClick={() => level(i, l)}>{LEVEL_NAMES[l]}</button>)}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Reizen</h3>
        <div className="row"><span>Mindestgebot</span><input className="num" type="number" min={0} step={5} value={config.minBid} onChange={(e) => set({ minBid: num(e.target.value, 0) })} /></div>
        <div className="row"><span>Schritte</span><input className="num" type="number" min={1} value={config.bidStep} onChange={(e) => set({ bidStep: num(e.target.value, 1) })} /></div>
        <div className="seg small">
          <button className={config.minBid === 500 && config.bidStep === 5 ? 'on' : ''} onClick={() => set({ minBid: 500, bidStep: 5 })}>500 / 5er (Luzern)</button>
          <button className={config.minBid === 600 && config.bidStep === 10 ? 'on' : ''} onClick={() => set({ minBid: 600, bidStep: 10 })}>600 / 10er (offiziell)</button>
        </div>
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="row"><span>Ziel der Gegner</span><input className="num" type="number" min={100} step={50} value={config.oppTarget} onChange={(e) => set({ oppTarget: num(e.target.value, 100) })} /></div>
        <div className="row"><span>Match</span><input className="num" type="number" min={157} value={config.matchTotal} onChange={(e) => set({ matchTotal: num(e.target.value, 157) })} /></div>
        <div className="row"><span>König steigt aus: Gegner schreiben</span>
          <div className="seg small">
            {[157, 257].map((v) => <button key={v} className={config.declinePoints === v ? 'on' : ''} onClick={() => set({ declinePoints: v })}>{v} + Stöck</button>)}
          </div>
        </div>
        <div className="row"><span>Weis</span>
          <div className="seg small">
            {([['jede', 'Jede Runde'], ['erste', 'Nur 1. Runde'], ['aus', 'Aus']] as [WeisRule, string][]).map(([k, l]) => (
              <button key={k} className={config.weis === k ? 'on' : ''} onClick={() => set({ weis: k })}>{l}</button>
            ))}
          </div>
        </div>
      </section>
      <p className="muted">3 Spieler, 10 Karten und 6 auf dem Tisch. Wer am meisten bietet, wird König, nimmt die 6 Karten und legt 6 ab. Der König muss sein Gebot erreichen, die beiden anderen spielen zusammen auf {config.oppTarget}. Ab Runde 2 bestimmt die unterste Karte den Trumpf (6 = Undenufe, Ass = Obenabe).</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
