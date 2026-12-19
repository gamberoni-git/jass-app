import type { Card, Suit } from '../core/cards';
import { GermanSuit } from './SuitIcon';

/**
 * Own drawing of a Swiss-German Jass card in the classic layout:
 * pips 6–9 in two columns (7 and 9 with a centre pip), Banner with flag,
 * Ass with one large symbol, single-headed full figures for Under, Ober (symbol above) and König (seated).
 * viewBox 0 0 100 150.
 */
const SUIT_TINT: Record<Suit, { coat: string; trim: string }> = {
  S: { coat: '#c8302c', trim: '#f0b81c' },
  H: { coat: '#2c5aa0', trim: '#f0b81c' },
  R: { coat: '#2f7d3a', trim: '#d0202e' },
  E: { coat: '#7a3b1e', trim: '#3f8f2a' },
};

const PIPS: Record<number, [number, number][]> = {
  6: [[32, 38], [68, 38], [32, 75], [68, 75], [32, 112], [68, 112]],
  7: [[32, 34], [68, 34], [50, 56], [32, 80], [68, 80], [32, 116], [68, 116]],
  8: [[32, 30], [68, 30], [32, 60], [68, 60], [32, 90], [68, 90], [32, 120], [68, 120]],
  9: [[32, 30], [68, 30], [32, 58], [68, 58], [50, 75], [32, 92], [68, 92], [32, 120], [68, 120]],
};

function Pip({ suit, x, y, s, rot = 0 }: { suit: Suit; x: number; y: number; s: number; rot?: number }) {
  return (
    <g transform={`translate(${x - s / 2} ${y - s / 2}) scale(${s / 100})${rot ? ` rotate(${rot} 50 50)` : ''}`}>
      <GermanSuit suit={suit} />
    </g>
  );
}

function Person({ suit, rank }: { suit: Suit; rank: 11 | 12 | 13 }) {
  const t = SUIT_TINT[suit];
  const skin = '#f3cfa8';
  if (rank === 13) {
    // König: seated on a throne, crown, beard, sceptre; suit symbol top left
    return (
      <g>
        <rect x="26" y="40" width="48" height="82" rx="4" fill="#8a5a2b" stroke="#3a2608" strokeWidth="1.5" />
        <rect x="30" y="44" width="40" height="40" rx="3" fill="#b07a3c" />
        <path d="M40 46 L42 36 L46 42 L50 33 L54 42 L58 36 L60 46 Z" fill="#f0b81c" stroke="#7a5a00" strokeWidth="1.5" />
        <circle cx="50" cy="54" r="8" fill={skin} stroke="#5a3a20" strokeWidth="1" />
        <path d="M43 56 Q50 72 57 56 Q50 62 43 56 Z" fill="#e9e3d6" stroke="#8a8270" strokeWidth="1" />
        <path d="M34 66 Q50 60 66 66 L70 106 L30 106 Z" fill={t.coat} stroke="#222" strokeWidth="1.5" />
        <path d="M46 64 L54 64 L56 106 L44 106 Z" fill={t.trim} opacity="0.9" />
        <path d="M30 106 L70 106 L72 124 L28 124 Z" fill={t.coat} stroke="#222" strokeWidth="1.5" opacity="0.85" />
        <rect x="34" y="124" width="10" height="6" rx="2" fill="#3a2608" />
        <rect x="56" y="124" width="10" height="6" rx="2" fill="#3a2608" />
        <path d="M68 70 L76 40" stroke="#c99a1c" strokeWidth="3" strokeLinecap="round" />
        <circle cx="76" cy="38" r="3.5" fill="#f0b81c" stroke="#7a5a00" strokeWidth="1" />
        <circle cx="66" cy="78" r="3.5" fill={skin} />
        <Pip suit={suit} x={22} y={30} s={24} />
      </g>
    );
  }
  const holdUp = rank === 12; // Ober holds the symbol above, Under below
  return (
    <g>
      {/* hat */}
      {rank === 12 ? (
        <>
          <ellipse cx="50" cy="34" rx="14" ry="4" fill="#222" />
          <path d="M42 34 Q50 20 58 34 Z" fill="#222" />
          <path d="M57 30 Q70 16 74 22 Q66 24 58 32 Z" fill={t.trim} />
        </>
      ) : (
        <path d="M40 36 Q50 22 60 36 Z" fill={t.trim} stroke="#222" strokeWidth="1.2" />
      )}
      <circle cx="50" cy="43" r="8" fill={skin} stroke="#5a3a20" strokeWidth="1" />
      {rank === 12 && <path d="M45 47 Q50 50 55 47" stroke="#5a3a20" strokeWidth="2" fill="none" />}
      {/* body */}
      <path d="M36 54 Q50 49 64 54 L66 92 L34 92 Z" fill={t.coat} stroke="#222" strokeWidth="1.5" />
      <path d="M36 70 L64 70" stroke={t.trim} strokeWidth="4" />
      <path d="M48 54 L52 54 L52 92 L48 92 Z" fill={t.trim} opacity="0.8" />
      {/* legs */}
      <path d="M38 92 L47 92 L46 126 L39 126 Z" fill={rank === 12 ? '#e9e3d6' : t.trim} stroke="#222" strokeWidth="1.2" />
      <path d="M53 92 L62 92 L61 126 L54 126 Z" fill={rank === 12 ? '#e9e3d6' : t.trim} stroke="#222" strokeWidth="1.2" />
      <path d="M36 126 L47 126 L47 131 L34 131 Z" fill="#3a2608" />
      <path d="M53 126 L64 126 L66 131 L53 131 Z" fill="#3a2608" />
      {/* arm + symbol */}
      {holdUp ? (
        <>
          <path d="M62 58 L72 40" stroke={t.coat} strokeWidth="6" strokeLinecap="round" />
          <circle cx="72" cy="40" r="3.5" fill={skin} />
          <Pip suit={suit} x={76} y={24} s={26} />
          <path d="M38 58 L32 84" stroke={t.coat} strokeWidth="6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M62 58 L70 88" stroke={t.coat} strokeWidth="6" strokeLinecap="round" />
          <circle cx="70" cy="90" r="3.5" fill={skin} />
          <Pip suit={suit} x={76} y={108} s={26} />
          <path d="M38 58 L30 80" stroke={t.coat} strokeWidth="6" strokeLinecap="round" />
          <path d="M30 80 L24 40" stroke="#8a8a8a" strokeWidth="2.5" />
        </>
      )}
    </g>
  );
}

/** Banner: white flag on a diagonal striped pole, red and blue ribbons crossing, two suit symbols. Point-symmetric. */
function Banner({ suit }: { suit: Suit }) {
  const half = (
    <g>
      <path d="M50 75 C 36 66, 22 58, 10 56 L 8 64 L 14 62 L 12 70 C 24 70, 38 76, 50 75 Z" fill="#d8402e" stroke="#7a1a10" strokeWidth="1" />
      <path d="M50 75 C 62 66, 74 60, 90 58 L 92 66 L 86 64 L 88 72 C 76 72, 62 78, 50 75 Z" fill="#3a86c8" stroke="#164a7a" strokeWidth="1" />
      <Pip suit={suit} x={33} y={33} s={26} />
    </g>
  );
  return (
    <g>
      <path d="M16 18 Q50 10 84 18 L84 132 Q50 140 16 132 Z" fill="#fbfbf7" stroke="#b5b5b5" strokeWidth="1.2" />
      {half}
      <g transform="rotate(180 50 75)">{half}</g>
      <path d="M50 75 C 40 64, 26 56, 12 54" stroke="#d8402e" strokeWidth="9" fill="none" strokeLinecap="round" opacity="0.95" />
      <path d="M50 75 C 60 86, 74 94, 88 96" stroke="#d8402e" strokeWidth="9" fill="none" strokeLinecap="round" opacity="0.95" />
      <path d="M50 75 C 60 64, 74 56, 88 54" stroke="#3a86c8" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M50 75 C 40 86, 26 94, 12 96" stroke="#3a86c8" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M22 136 L80 14" stroke="#e9c33a" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M22 136 L80 14" stroke="#c8202a" strokeWidth="3.5" strokeDasharray="3 4" />
      <path d="M80 14 L84 4 L77 11 Z" fill="#3a3a3a" />
      <path d="M22 136 L18 146 L25 139 Z" fill="#3a3a3a" />
    </g>
  );
}

/** Ass (Daus) in the classic composition per suit. Point-symmetric, own drawing. */
function Ass({ suit }: { suit: Suit }) {
  const band = (c1: string, c2: string) => (
    <g>
      <path d="M6 64 L94 64 L94 86 L6 86 Z" fill={c1} />
      <path d="M6 64 L50 64 L50 86 L6 86 Z" fill={c2} opacity={c1 === c2 ? 0 : 1} />
      <path d="M6 64 Q14 75 6 86 Z M94 64 Q86 75 94 86 Z" fill="#f2c318" />
      <ellipse cx="50" cy="75" rx="24" ry="8" fill="#fff" stroke="#555" strokeWidth="1" />
    </g>
  );
  if (suit === 'S') {
    return (
      <g>
        {band('#3a86c8', '#3a86c8')}
        <Pip suit="S" x={50} y={34} s={44} />
        <g transform="rotate(180 50 75)"><Pip suit="S" x={50} y={34} s={44} /></g>
      </g>
    );
  }
  if (suit === 'H') {
    return (
      <g>
        {band('#3a86c8', '#d8402e')}
        <Pip suit="H" x={50} y={34} s={44} />
        <g transform="rotate(180 50 75)"><Pip suit="H" x={50} y={34} s={44} /></g>
      </g>
    );
  }
  if (suit === 'R') {
    return (
      <g>
        <path d="M58 40 C 30 60, 76 80, 42 110" stroke="#3a86c8" strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M62 44 C 36 66, 80 84, 46 114" stroke="#d8402e" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M24 56 Q34 50 44 60 Q32 62 24 56 Z M76 94 Q66 100 56 90 Q68 88 76 94 Z" fill="#3f8f2a" />
        <path d="M70 60 Q78 54 84 60 Q78 66 70 60 Z M30 90 Q22 96 16 90 Q22 84 30 90 Z" fill="#d8402e" />
        <path d="M20 30 Q14 22 22 18" stroke="#3a86c8" strokeWidth="3" fill="none" />
        <path d="M80 120 Q86 128 78 132" stroke="#3a86c8" strokeWidth="3" fill="none" />
        <Pip suit="R" x={60} y={36} s={42} />
        <Pip suit="R" x={40} y={114} s={42} />
      </g>
    );
  }
  // Eicheln: two acorns side by side in an ornamental frame with crossed spears
  return (
    <g>
      <path d="M14 16 L86 134 M86 16 L14 134" stroke="#b08a2a" strokeWidth="1.5" />
      {[0, 180].map((r) => (
        <g key={r} transform={`rotate(${r} 50 75)`}>
          <path d="M30 22 Q50 8 70 22 Q76 34 62 40 Q50 36 38 40 Q24 34 30 22 Z" fill="#d8402e" stroke="#7a1a10" strokeWidth="1.5" />
          <path d="M40 22 Q50 16 60 22 Q58 30 50 30 Q42 30 40 22 Z" fill="#3a86c8" />
          <path d="M34 40 Q42 34 50 40 Q58 34 66 40 Q58 48 50 46 Q42 48 34 40 Z" fill="#f2c318" stroke="#7a5a00" strokeWidth="1" />
          <circle cx="20" cy="30" r="2.5" fill="#d8402e" /><circle cx="80" cy="30" r="2.5" fill="#3a86c8" />
          <path d="M22 44 Q30 40 32 48 Q26 50 22 44 Z" fill="#3f8f2a" />
        </g>
      ))}
      <path d="M50 46 L50 104" stroke="#d8402e" strokeWidth="5" />
      <Pip suit="E" x={30} y={75} s={36} />
      <g transform="rotate(180 50 75)"><Pip suit="E" x={30} y={75} s={36} /></g>
    </g>
  );
}

const INDEX: Record<number, string> = { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'U', 12: 'O', 13: 'K', 14: 'A' };

export function GermanFace({ card }: { card: Card }) {
  const { suit, rank } = card;
  let center: React.ReactNode;
  if (rank <= 9) {
    const vine = suit === 'E' || suit === 'R';
    center = (
      <g>
        {vine && (
          <g>
            <path d="M50 132 C 46 110, 54 90, 50 75 C 46 60, 54 40, 50 18" stroke="#2e6b1e" strokeWidth="2.5" fill="none" />
            {[30, 52, 98, 120].map((y, i) => (
              <path key={y} d={`M50 ${y} q ${i % 2 ? 9 : -9} -6 ${i % 2 ? 14 : -14} -2 q ${i % 2 ? -6 : 6} 6 ${i % 2 ? -14 : 14} 2 Z`} fill="#3f8f2a" />
            ))}
          </g>
        )}
        {PIPS[rank].map(([x, y], i) => (
          <Pip key={i} suit={suit} x={x} y={y} s={26} rot={suit === 'E' ? (x > 50 ? 180 : x < 50 ? 0 : -90) : 0} />
        ))}
      </g>
    );
  } else if (rank === 10) {
    center = <Banner suit={suit} />;
  } else if (rank === 14) {
    center = <Ass suit={suit} />;
  } else {
    center = <Person suit={suit} rank={rank as 11 | 12 | 13} />;
  }
  const label = rank === 11 ? 'UNDER' : rank === 12 ? 'OBER' : rank === 13 ? 'KÖNIG' : null;
  const corner = (
    <>
      <text x="9" y="19" fontSize="15" fontWeight="700" fill="#1b1b1b" fontFamily="Georgia, 'Times New Roman', serif">{INDEX[rank]}</text>
      {rank !== 14 && <Pip suit={suit} x={14} y={27} s={9} />}
    </>
  );
  return (
    <>
      <rect x="2" y="2" width="96" height="146" rx="8" fill="#fffdf6" stroke="#777" strokeWidth="1.5" />
      {center}
      {label ? (
        <>
          <text x="50" y="14" fontSize="9" fontWeight="700" letterSpacing="0.5" textAnchor="middle" fill="#1b1b1b" fontFamily="Georgia, serif">{label}</text>
          <text x="50" y="14" fontSize="9" fontWeight="700" letterSpacing="0.5" textAnchor="middle" fill="#1b1b1b" fontFamily="Georgia, serif" transform="rotate(180 50 75)">{label}</text>
          {/* small suit mark top left so the card is readable when fanned in the hand */}
          <Pip suit={suit} x={12} y={12} s={11} />
        </>
      ) : rank === 14 || rank === 10 ? null : (
        <>
          {corner}
          <g transform="rotate(180 50 75)">{corner}</g>
        </>
      )}
    </>
  );
}
