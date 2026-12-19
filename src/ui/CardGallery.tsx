import { DeArtPicker } from './DeArtPicker';
import { fullDeck, SUIT_NAMES } from '../core/cards';
import type { DeckStyle } from '../core/cards';
import { CardView } from './CardView';

export function CardGallery({ onBack }: { onBack: () => void }) {
  return (
    <div className="gallery">
      <button className="link" onClick={onBack}>← Zurück</button>
      {(['de', 'fr'] as DeckStyle[]).map((st) => (
        <section key={st}>
          <h2>{st === 'de' ? 'Deutschschweizer Karten' : 'Französische Karten'}</h2>
          {st === 'de' && <div className="setup"><DeArtPicker style="de" /></div>}
          {(['S', 'H', 'R', 'E'] as const).map((s) => (
            <div key={s} className="gallery-row">
              <span>{SUIT_NAMES[st][s]}</span>
              <div>{fullDeck().filter((c) => c.suit === s).map((c) => <CardView key={c.rank} card={c} style={st} width={70} />)}</div>
            </div>
          ))}
        </section>
      ))}
      <p className="hint">Französische Karten: SVG-cards von David Bellot und Huub de Beer, Lizenz LGPL-2.1. Deutschschweizer Karten: eigene Zeichnung oder SVG-Set von Diego Steiner (CC BY-NC-SA 4.0).</p>
    </div>
  );
}
