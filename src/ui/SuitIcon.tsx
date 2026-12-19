import { useId } from 'react';
import { svgCardUrl, useDeArt } from './deckArt';
import type { DeckStyle, Suit } from '../core/cards';

/** Own suit artwork (no third-party card designs). viewBox 0..100 */
export function SuitIcon({ suit, style, size = 24 }: { suit: Suit; style: DeckStyle; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {style === 'fr' ? <FrenchSuit suit={suit} /> : <GermanSuit suit={suit} />}
    </svg>
  );
}

export function FrenchSuit({ suit }: { suit: Suit }) {
  switch (suit) {
    case 'R': // Herz
      return <path d="M50 88 C 12 60, 6 34, 22 20 C 34 10, 48 16, 50 30 C 52 16, 66 10, 78 20 C 94 34, 88 60, 50 88 Z" fill="#d0202e" />;
    case 'S': // Ecken / Karo
      return <path d="M50 6 L84 50 L50 94 L16 50 Z" fill="#d0202e" />;
    case 'H': // Schaufel / Pik
      return (
        <g fill="#1b1b1b">
          <path d="M50 6 C 30 30, 8 44, 14 64 C 20 80, 40 78, 48 66 C 46 78, 42 86, 34 92 L66 92 C 58 86, 54 78, 52 66 C 60 78, 80 80, 86 64 C 92 44, 70 30, 50 6 Z" />
        </g>
      );
    case 'E': // Kreuz
      return (
        <g fill="#1b1b1b">
          <circle cx="50" cy="28" r="18" />
          <circle cx="28" cy="58" r="18" />
          <circle cx="72" cy="58" r="18" />
          <path d="M46 50 L54 50 L58 92 L42 92 Z" />
        </g>
      );
  }
}

/** Crop (x y w h in card units) of one pip on the Six of the SVG set, used as suit icon when that design is active. */
const SVG_PIP: Record<Suit, [number, number, number, number]> = { S: [15, 20, 50, 50], H: [9.5, 24, 60, 60], R: [14, 35, 46, 46], E: [9, 67, 67, 30] };

export function GermanSuit({ suit }: { suit: Suit }) {
  const uid = useId().replace(/:/g, '');
  const art = useDeArt();
  if (art === 'svg') {
    const url = svgCardUrl(suit, 6);
    const [vx, vy, vw, vh] = SVG_PIP[suit];
    const k = 100 / Math.max(vw, vh);
    if (url) return (
      <svg x={(100 - vw * k) / 2} y={(100 - vh * k) / 2} width={vw * k} height={vh * k} viewBox={`${vx} ${vy} ${vw} ${vh}`}>
        <image href={url} width="158.74" height="246.62" />
      </svg>
    );
  }
  switch (suit) {
    case 'S': // Schellen: yellow ball, diagonal red band with black edges, side shading, slit, small ring
      return (
        <g>
          <clipPath id={`b${uid}`}>
            <circle cx="52" cy="53" r="38" />
          </clipPath>
          <circle cx="15" cy="34" r="6" fill="none" stroke="#1b1b1b" strokeWidth="3.5" />
          <circle cx="15" cy="34" r="3" fill="#c8202a" />
          <circle cx="52" cy="53" r="38" fill="#f6d81c" />
          <g clipPath={`url(#b${uid})`}>
            <path d="M4 98 L104 18" stroke="#1b1b1b" strokeWidth="22" />
            <path d="M4 98 L104 18" stroke="#c8202a" strokeWidth="14" />
            <path d="M4 98 L104 18" stroke="#7a0f17" strokeWidth="2" />
            {[0, 1, 2, 3, 4, 5, 6].map((k) => (
              <path key={k} d={`M${74 + k * 2} ${20 + k * 9} q 10 6 16 ${k * 2 + 4}`} stroke="#1b1b1b" strokeWidth="1.6" fill="none" />
            ))}
            <path d="M18 70 Q24 86 40 90" stroke="#1b1b1b" strokeWidth="1.6" fill="none" />
            <path d="M14 60 Q18 78 30 86" stroke="#1b1b1b" strokeWidth="1.6" fill="none" />
          </g>
          <path d="M62 66 q -12 -2 -10 8 q 2 7 10 4" stroke="#1b1b1b" strokeWidth="4" fill="none" strokeLinecap="round" />
          <circle cx="62" cy="66" r="4" fill="#1b1b1b" />
          <circle cx="52" cy="53" r="38" fill="none" stroke="#1b1b1b" strokeWidth="3" />
          <path d="M34 30 Q40 24 50 22" stroke="#fffbe0" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'R': // Rosen: eight round yellow petals, black sepal tips between them, red centre
      return (
        <g>
          {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((a) => (
            <path key={`s${a}`} d="M44 30 L50 3 L56 30 Z" fill="#1b1b1b" transform={`rotate(${a} 50 50)`} />
          ))}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <ellipse key={a} cx="50" cy="22" rx="13" ry="15" fill="#f6d81c" stroke="#1b1b1b" strokeWidth="2.2" transform={`rotate(${a} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="18" fill="#d81f26" stroke="#1b1b1b" strokeWidth="3" />
          <circle cx="50" cy="50" r="11" fill="none" stroke="#8a1016" strokeWidth="2" />
          <circle cx="45" cy="45" r="3" fill="#ff8a80" />
        </g>
      );
    case 'H': // Schilten: black shield with pointed top and white geometric ornament
      return (
        <g>
          <path d="M18 30 L50 4 L82 30 L82 96 L18 96 Z" fill="#1b1b1b" stroke="#1b1b1b" strokeWidth="3" strokeLinejoin="round" />
          <path d="M24 32 L50 11 L76 32 L76 90 L24 90 Z" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="50" cy="30" r="6" fill="#fff" />
          <circle cx="50" cy="30" r="2.5" fill="#1b1b1b" />
          <path d="M28 66 L50 44 L72 66 L72 76 L50 54 L28 76 Z" fill="#fff" />
          <rect x="34" y="74" width="7" height="12" fill="#fff" />
          <rect x="59" y="74" width="7" height="12" fill="#fff" />
          <path d="M47 62 L53 62 L53 86 L47 86 Z" fill="#fff" />
        </g>
      );
    case 'E': // Eicheln: lying acorn, yellow ribbed nut, green net-patterned cap, stem to the right
      return (
        <g>
          <clipPath id={`c${uid}`}>
            <path d="M54 26 C 84 24, 92 40, 92 50 C 92 60, 84 76, 54 74 Z" />
          </clipPath>
          <path d="M58 30 L22 30 C 4 30, 4 70, 22 70 L58 70 Z" fill="#f6d81c" stroke="#1b1b1b" strokeWidth="3" strokeLinejoin="round" />
          {[38, 46, 54, 62].map((y) => (
            <path key={y} d={`M16 ${y} L56 ${y}`} stroke="#8a6a00" strokeWidth="1.4" />
          ))}
          <path d="M10 44 Q8 50 10 56" stroke="#1b1b1b" strokeWidth="2.5" fill="none" />
          <path d="M54 26 C 84 24, 92 40, 92 50 C 92 60, 84 76, 54 74 Z" fill="#2f9a3a" />
          <g clipPath={`url(#c${uid})`} stroke="#11451a" strokeWidth="2.2">
            {[-30, -18, -6, 6, 18, 30, 42].map((d) => (
              <path key={`a${d}`} d={`M${50 + d} 20 l 40 60`} />
            ))}
            {[-30, -18, -6, 6, 18, 30, 42].map((d) => (
              <path key={`b${d}`} d={`M${50 + d} 80 l 40 -60`} />
            ))}
          </g>
          <path d="M54 26 C 84 24, 92 40, 92 50 C 92 60, 84 76, 54 74 Z" fill="none" stroke="#1b1b1b" strokeWidth="3" />
          <path d="M91 50 L98 50" stroke="#1b1b1b" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
  }
}
