import type { Card, DeckStyle } from '../core/cards';
import { cardName } from '../core/cards';
import { GermanFace } from './GermanCard';
import { svgCardUrl, useDeArt } from './deckArt';
import frSprite from '../assets/cards-fr.svg?raw';

interface Props {
  card?: Card;
  style: DeckStyle;
  faceDown?: boolean;
  onClick?: () => void;
  playable?: boolean;
  dimmed?: boolean;
  width?: number | string;
  className?: string;
}

const FR_SUIT: Record<Card['suit'], string> = { S: 'diamond', H: 'spade', R: 'heart', E: 'club' };
const FR_RANK: Record<number, string> = { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'jack', 12: 'queen', 13: 'king', 14: '1' };

/** Hidden sprite with the French cards (SVG-cards by David Bellot / Huub de Beer, LGPL-2.1). Render once. */
export function FrenchCardSprite() {
  return <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: frSprite }} />;
}

export function CardView({ card, style, faceDown, onClick, playable, dimmed, width = 64, className }: Props) {
  const art = useDeArt();
  const cls = ['card', playable ? 'playable' : '', dimmed ? 'dimmed' : '', className ?? ''].join(' ');
  if (faceDown || !card) {
    return (
      <svg className={cls} viewBox="0 0 100 150" style={{ width }} aria-label="verdeckte Karte">
        <rect x="2" y="2" width="96" height="146" rx="9" fill="#fff" stroke="#999" strokeWidth="2" />
        <rect x="8" y="8" width="84" height="134" rx="6" fill="#8b1e2b" />
        <path d="M50 30 L56 44 L50 58 L44 44 Z M50 92 L56 106 L50 120 L44 106 Z M28 75 L42 69 L56 75 L42 81 Z M44 75 L58 69 L72 75 L58 81 Z" fill="#f3e3b5" opacity="0.85" />
        <rect x="12" y="12" width="76" height="126" rx="4" fill="none" stroke="#f3e3b5" strokeWidth="2" />
      </svg>
    );
  }
  if (style === 'fr') {
    return (
      <svg className={cls} viewBox="0 0 169.075 244.64" style={{ width }} onClick={playable ? onClick : undefined} role={onClick ? 'button' : undefined} aria-label={cardName(card, style)}>
        <use href={`#fr-${FR_SUIT[card.suit]}_${FR_RANK[card.rank]}`} />
      </svg>
    );
  }
  const url = art === 'svg' ? svgCardUrl(card.suit, card.rank) : undefined;
  return (
    <svg className={cls} viewBox="0 0 100 150" style={{ width }} onClick={playable ? onClick : undefined} role={onClick ? 'button' : undefined} aria-label={cardName(card, style)}>
      {url ? (
        <>
          <rect x="1" y="1" width="98" height="148" rx="8" fill="#fff" stroke="#999" strokeWidth="1.5" />
          <image href={url} x="2" y="2" width="96" height="146" preserveAspectRatio="xMidYMid meet" />
        </>
      ) : <GermanFace card={card} />}
    </svg>
  );
}
