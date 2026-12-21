import type { Card, DeckStyle } from '../core/cards';
import type { AiLevel } from '../games/schieber/state';
import { LEVEL_NAMES } from '../games/schieber/labels';
import { CardView } from './CardView';
import { DeArtPicker } from './DeArtPicker';
import { PlayerNamesEditor } from './PlayerNamesEditor';

/** "Karten" section of every setup: German/French cards, card design and player names. */
export function CardsSection({ style, onStyle, sample = () => ({ suit: 'R', rank: 14 }), manyNames }: {
  style: DeckStyle;
  onStyle: (s: DeckStyle) => void;
  /** card shown on the style buttons */
  sample?: (s: DeckStyle) => Card;
  manyNames?: boolean;
}) {
  return (
    <section>
      <h3>Karten</h3>
      <div className="seg">
        {(['de', 'fr'] as DeckStyle[]).map((s) => (
          <button key={s} className={style === s ? 'on' : ''} onClick={() => onStyle(s)}>
            <CardView card={sample(s)} style={s} width={40} />{s === 'de' ? 'Deutsch' : 'Französisch'}
          </button>
        ))}
      </div>
      <DeArtPicker style={style} />
      <PlayerNamesEditor many={manyNames} />
    </section>
  );
}

/** One row per computer player to choose its strength. `rows`: label and index into `levels`. */
export function LevelRows<L extends AiLevel[]>({ rows, levels, onChange }: { rows: [string, number][]; levels: L; onChange: (l: L) => void }) {
  const set = (i: number, l: AiLevel) => { const a = [...levels] as L; a[i] = l; onChange(a); };
  return rows.map(([label, i]) => (
    <div className="row" key={label}>
      <span>{label}</span>
      <div className="seg small">
        {([1, 2, 3] as AiLevel[]).map((l) => (
          <button key={l} className={(levels[i] ?? 2) === l ? 'on' : ''} onClick={() => set(i, l)}>{LEVEL_NAMES[l]}</button>
        ))}
      </div>
    </div>
  ));
}
