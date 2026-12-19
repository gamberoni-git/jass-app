import type { DeckStyle } from '../core/cards';
import { DE_ART_CREDIT, setDeArt, useDeArt } from './deckArt';

/** Choice between the two German card designs (shown only for German cards). */
export function DeArtPicker({ style }: { style: DeckStyle }) {
  const art = useDeArt();
  if (style !== 'de') return null;
  return (
    <>
      <div className="row"><span>Design</span>
        <div className="seg small">
          <button className={art === 'svg' ? 'on' : ''} onClick={() => setDeArt('svg')}>Standard</button>
          <button className={art === 'classic' ? 'on' : ''} onClick={() => setDeArt('classic')}>Eigene Zeichnung</button>
        </div>
      </div>
      {art === 'svg' && <p className="muted small-print">{DE_ART_CREDIT}</p>}
    </>
  );
}
