// Swiss 36-card Jass deck. Internal suit ids map to German and French faces.
export type Suit = 'S' | 'H' | 'R' | 'E'; // Schellen/Ecken, scHilten/Schaufel, Rosen/Herz, Eicheln/Kreuz
export type Rank = 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=Under/Bube 12=Ober/Dame 13=König 14=Ass

export interface Card {
  suit: Suit;
  rank: Rank;
}

export type DeckStyle = 'de' | 'fr';

export const SUITS: Suit[] = ['S', 'H', 'R', 'E'];
export const RANKS: Rank[] = [6, 7, 8, 9, 10, 11, 12, 13, 14];

export const SUIT_NAMES: Record<DeckStyle, Record<Suit, string>> = {
  de: { S: 'Schellen', H: 'Schilten', R: 'Rosen', E: 'Eicheln' },
  fr: { S: 'Ecken', H: 'Schaufel', R: 'Herz', E: 'Kreuz' },
};

export const RANK_NAMES: Record<DeckStyle, Record<Rank, string>> = {
  de: { 6: '6', 7: '7', 8: '8', 9: '9', 10: 'Banner', 11: 'Under', 12: 'Ober', 13: 'König', 14: 'Ass' },
  fr: { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' },
};

export const RANK_SHORT: Record<DeckStyle, Record<Rank, string>> = {
  de: { 6: '6', 7: '7', 8: '8', 9: '9', 10: 'B', 11: 'U', 12: 'O', 13: 'K', 14: 'A' },
  fr: { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'B', 12: 'D', 13: 'K', 14: 'A' },
};

export function cardId(c: Card): string {
  return `${c.suit}${c.rank}`;
}

export function sameCard(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}

export function cardName(c: Card, style: DeckStyle): string {
  return `${SUIT_NAMES[style][c.suit]} ${RANK_NAMES[style][c.rank]}`;
}

export function fullDeck(): Card[] {
  const d: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ suit: s, rank: r });
  return d;
}

/** Fisher-Yates shuffle with injectable RNG (for tests / seeded games). */
export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(players: number, rng?: () => number): Card[][] {
  const d = shuffle(fullDeck(), rng);
  const per = d.length / players;
  return Array.from({ length: players }, (_, p) => d.slice(p * per, (p + 1) * per));
}

/** Simple seedable PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
