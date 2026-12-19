import type { Card, Suit, Rank } from '../../core/cards';
import { SUITS, cardId } from '../../core/cards';

export type Mode =
  | { kind: 'trump'; suit: Suit }
  | { kind: 'obenabe' }
  | { kind: 'undenufe' }
  | { kind: 'slalom'; start?: 'obenabe' | 'undenufe' } // alternates each trick; the leader of trick 1 picks the start
  | { kind: 'misere' }
  | { kind: 'coiffeur'; start: 'obenabe' | 'undenufe' }; // 5 tricks in the start direction, then 4 in the other // Obenabe ranking, each team writes the points the opponents made

/** A mode as it applies to a single trick (always trump / obenabe / undenufe). */
export type PlayMode = { kind: 'trump'; suit: Suit } | { kind: 'obenabe' } | { kind: 'undenufe' };

export type ModeKey = `trump-${Suit}` | 'obenabe' | 'undenufe' | 'slalom' | 'misere' | 'coiffeur';
export const MODE_KEYS: ModeKey[] = ['trump-S', 'trump-H', 'trump-R', 'trump-E', 'obenabe', 'undenufe', 'slalom', 'misere'];

export const BASE_MODES: Mode[] = [
  ...SUITS.map((s) => ({ kind: 'trump', suit: s }) as Mode),
  { kind: 'obenabe' },
  { kind: 'undenufe' },
];
export const ALL_MODES: Mode[] = BASE_MODES;

export function availableModes(opts: { slalom: boolean; misere: boolean }): Mode[] {
  const res = BASE_MODES.slice();
  if (opts.slalom) res.push({ kind: 'slalom' });
  if (opts.misere) res.push({ kind: 'misere' });
  return res;
}

export function playMode(m: Mode, trickNo: number): PlayMode {
  if (m.kind === 'slalom') {
    const first = m.start ?? 'obenabe';
    const second = first === 'obenabe' ? 'undenufe' : 'obenabe';
    return { kind: trickNo % 2 === 0 ? first : second };
  }
  if (m.kind === 'misere') return { kind: 'obenabe' };
  if (m.kind === 'coiffeur') {
    const other = m.start === 'obenabe' ? 'undenufe' : 'obenabe';
    return { kind: trickNo < 5 ? m.start : other };
  }
  return m;
}

export function modeKey(m: Mode): ModeKey {
  return m.kind === 'trump' ? `trump-${m.suit}` : m.kind;
}

export function isTrump(c: Card, m: Mode | PlayMode): boolean {
  return m.kind === 'trump' && c.suit === m.suit;
}

/** Strength of a card within its own suit for the given mode. Higher = stronger. */
export function rankStrength(c: Card, m: Mode | PlayMode): number {
  if (m.kind === 'trump' && c.suit === m.suit) {
    if (c.rank === 11) return 30; // Buur
    if (c.rank === 9) return 29; // Nell
    return 10 + c.rank;
  }
  if (m.kind === 'undenufe') return 20 - c.rank;
  return c.rank;
}

export function cardPoints(c: Card, m: Mode | PlayMode): number {
  const r: Rank = c.rank;
  if (m.kind === 'trump' && c.suit === m.suit) {
    return ({ 6: 0, 7: 0, 8: 0, 9: 14, 10: 10, 11: 20, 12: 3, 13: 4, 14: 11 } as Record<Rank, number>)[r];
  }
  if (m.kind === 'obenabe' || m.kind === 'misere') {
    return ({ 6: 0, 7: 0, 8: 8, 9: 0, 10: 10, 11: 2, 12: 3, 13: 4, 14: 11 } as Record<Rank, number>)[r];
  }
  if (m.kind === 'undenufe') {
    return ({ 6: 11, 7: 0, 8: 8, 9: 0, 10: 10, 11: 2, 12: 3, 13: 4, 14: 0 } as Record<Rank, number>)[r];
  }
  return ({ 6: 0, 7: 0, 8: 0, 9: 0, 10: 10, 11: 2, 12: 3, 13: 4, 14: 11 } as Record<Rank, number>)[r];
}

export interface Play {
  player: number;
  card: Card;
}

/** Index (within trick) of the currently winning play. */
export function trickWinnerIndex(trick: Play[], m: Mode | PlayMode): number {
  let best = 0;
  for (let i = 1; i < trick.length; i++) {
    if (beats(trick[i].card, trick[best].card, trick[0].card.suit, m)) best = i;
  }
  return best;
}

/** Does card a beat the currently winning card b (led suit given)? */
export function beats(a: Card, b: Card, led: Suit, m: Mode | PlayMode): boolean {
  const at = isTrump(a, m);
  const bt = isTrump(b, m);
  if (at && !bt) return true;
  if (!at && bt) return false;
  if (at && bt) return rankStrength(a, m) > rankStrength(b, m);
  if (a.suit !== b.suit) return a.suit === led && b.suit !== led;
  return rankStrength(a, m) > rankStrength(b, m);
}

export function legalCards(hand: Card[], trick: Play[], m: Mode | PlayMode): Card[] {
  if (trick.length === 0) return hand.slice();
  const led = trick[0].card.suit;
  const follow = hand.filter((c) => c.suit === led);
  if (m.kind !== 'trump') return follow.length ? follow : hand.slice();

  const T = m.suit;
  if (led === T) {
    // Trump led: must follow, but never forced to play the Buur.
    const nonBuur = follow.filter((c) => c.rank !== 11);
    return nonBuur.length ? follow : hand.slice();
  }
  // Side suit led.
  const trumps = hand.filter((c) => c.suit === T);
  const onlyTrumps = trumps.length === hand.length;
  const trickTrumps = trick.filter((p) => p.card.suit === T).map((p) => rankStrength(p.card, m));
  const highestTrump = trickTrumps.length ? Math.max(...trickTrumps) : -1;
  const allowTrump = (c: Card) => onlyTrumps || rankStrength(c, m) > highestTrump;
  if (follow.length) return [...follow, ...trumps.filter(allowTrump)];
  const res = hand.filter((c) => c.suit !== T || allowTrump(c));
  return res.length ? res : hand.slice();
}

// ---------------- Weis ----------------

export type WeisKind = 'folge' | 'vierling' | 'stoeck';
export interface Weis {
  kind: WeisKind;
  cards: Card[];
  points: number;
  /** Comparison helpers */
  length: number;
  top: Rank;
  suit?: Suit;
}

const FOLGE_POINTS: Record<number, number> = { 3: 20, 4: 50, 5: 100, 6: 150, 7: 200, 8: 250, 9: 300 };

export function findWeis(hand: Card[], opts: { vierBuurNell: boolean } = { vierBuurNell: true }): Weis[] {
  const res: Weis[] = [];
  // Sequences in natural order 6..A
  for (const s of SUITS) {
    const ranks = hand.filter((c) => c.suit === s).map((c) => c.rank).sort((a, b) => a - b);
    let run: Rank[] = [];
    const flush = () => {
      if (run.length >= 3) {
        res.push({
          kind: 'folge',
          cards: run.map((r) => ({ suit: s, rank: r })),
          points: FOLGE_POINTS[run.length],
          length: run.length,
          top: run[run.length - 1],
          suit: s,
        });
      }
    };
    for (const r of ranks) {
      if (run.length && r === run[run.length - 1] + 1) run.push(r);
      else {
        flush();
        run = [r];
      }
    }
    flush();
  }
  // Four of a kind
  for (const r of [10, 11, 12, 13, 14, 9] as Rank[]) {
    const four = hand.filter((c) => c.rank === r);
    if (four.length === 4) {
      let pts = 100;
      if (r === 11) pts = opts.vierBuurNell ? 200 : 100;
      if (r === 9) pts = opts.vierBuurNell ? 150 : 0;
      if (pts > 0) res.push({ kind: 'vierling', cards: four, points: pts, length: 4, top: r });
    }
  }
  return res;
}

export function hasStoeck(hand: Card[], m: Mode): boolean {
  if (m.kind !== 'trump') return false;
  return hand.some((c) => c.suit === m.suit && c.rank === 12) && hand.some((c) => c.suit === m.suit && c.rank === 13);
}

/**
 * Compare two Weis. >0 if a is better. Swiss rules (Swisslos / Jassverzeichnis):
 * 1. more points, 2. more cards (Folge beats Vierling at equal points),
 * 3. higher top card (in Undenufe the lower one wins), 4. Weis in trump suit.
 * 5. Vorhand: handled by the caller (earlier player in play order wins a full tie).
 */
export function compareWeis(a: Weis, b: Weis, m: Mode): number {
  if (a.points !== b.points) return a.points - b.points;
  if (a.cards.length !== b.cards.length) return a.cards.length - b.cards.length;
  if (a.top !== b.top) {
    const lowWins = m.kind === 'undenufe' || ((m.kind === 'slalom' || m.kind === 'coiffeur') && m.start === 'undenufe');
    return lowWins ? b.top - a.top : a.top - b.top;
  }
  const at = m.kind === 'trump' && a.suit === m.suit;
  const bt = m.kind === 'trump' && b.suit === m.suit;
  if (at !== bt) return at ? 1 : -1;
  return 0;
}

export function bestWeis(list: Weis[], m: Mode): Weis | null {
  let best: Weis | null = null;
  for (const w of list) if (!best || compareWeis(w, best, m) > 0) best = w;
  return best;
}

export function weisLabel(w: Weis): string {
  if (w.kind === 'stoeck') return 'Stöck';
  if (w.kind === 'vierling') return `Vier ${({ 9: 'Nell', 10: 'Zehner', 11: 'Buure', 12: 'Damen/Ober', 13: 'Könige', 14: 'Asse' } as Record<number, string>)[w.top]}`;
  const names: Record<number, string> = { 3: 'Dreiblatt', 4: 'Vierblatt', 5: 'Fünfblatt', 6: 'Sechsblatt', 7: 'Siebenblatt', 8: 'Achtblatt', 9: 'Neunblatt' };
  return names[w.length];
}

export const teamOf = (p: number) => p % 2;

export function suitIndex(s: Suit): number {
  return SUITS.indexOf(s);
}

export function idx36(c: Card): number {
  return suitIndex(c.suit) * 9 + (c.rank - 6);
}
export { cardId };
