import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import { seatNames } from '../../ui/seats';
import type { TSConfig } from './state';

export function TschauSeppSetup({ value, onChange, onStart, onBack }: SetupProps<TSConfig>) {
  const { style, config } = value;
  const set = (c: Partial<TSConfig>) => {
    const n = { ...config, ...c };
    if (n.players === 5 && n.cards === 7) n.cards = 6;
    onChange({ style, config: n });
  };
  const names = seatNames(config.players);
  const U = style === 'de' ? 'Under' : 'Bube';
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Tschau Sepp</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} sample={() => ({ suit: 'R', rank: 11 })} manyNames />
      <section>
        <h3>Spieler</h3>
        <div className="seg small">
          {([2, 3, 4, 5] as const).map((p) => <button key={p} className={config.players === p ? 'on' : ''} onClick={() => set({ players: p })}>{p}</button>)}
        </div>
        <div className="row"><span>Karten pro Spieler</span>
          <div className="seg small">
            {([5, 6, 7] as const).map((c) => <button key={c} disabled={config.players === 5 && c === 7} className={config.cards === c ? 'on' : ''} onClick={() => set({ cards: c })}>{c}</button>)}
          </div>
        </div>
        <LevelRows rows={names.slice(1).map((label, i) => [label, i])} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Wertung</h3>
        <div className="seg small">
          <button className={config.mode === 'points' ? 'on' : ''} onClick={() => set({ mode: 'points' })}>Punkte</button>
          <button className={config.mode === 'kids' ? 'on' : ''} onClick={() => set({ mode: 'kids' })}>Kinder-Variante</button>
        </div>
        {config.mode === 'points' ? (
          <>
            <div className="row"><span>Verloren ab</span><input className="num" type="number" min={20} max={1000} value={config.loseAt} onChange={(e) => set({ loseAt: intInput(e.target.value, 20) })} /></div>
            <p className="muted">Restkarten zählen: Ass 11, König 4, Ober 3, {U} 20, Banner/10 10, übrige Augenwert.</p>
          </>
        ) : <p className="muted">Eine Runde ohne Punkte: wer fertig ist, ist raus, gespielt wird bis der Verlierer feststeht.</p>}
      </section>
      <section>
        <h3>Optionen</h3>
        <label className="check"><input type="checkbox" checked={!config.drawnPlayNow} onChange={(e) => set({ drawnPlayNow: !e.target.checked })} /> Gezogene Karte erst in der nächsten Runde legen</label>
        <label className="check"><input type="checkbox" checked={config.noUnderOnUnder} onChange={(e) => set({ noUnderOnUnder: e.target.checked })} /> Kein {U} auf einen {U}</label>
      </section>
      <p className="muted">Gleiche Farbe oder gleiches Bild legen. 8 = aussetzen, 7 = nächster zieht 2 (mit 7 weitergeben), {U} = Farbe wünschen, Ass = gleiche Farbe bedienen, Banner = Richtungswechsel, 6 = Karte tauschen. Vor der zweitletzten Karte „Tschau“, vor der letzten „Sepp“ drücken – sonst 2 bzw. 4 Karten ziehen.</p>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
