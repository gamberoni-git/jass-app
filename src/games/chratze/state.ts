/**
 * Chratze (nach Wikipedia „Chratze“). 4 cards each, the next card turned up = trump. Bidding once around:
 * Chratze (declarer, needs ≥2 tricks), Mitgo (≥1 trick) or Weg. Then one exchange round with the stock (from the
 * Chratzer on); exchanging all 4 gives 5, one is discarded. The trump 6 may be swapped for the upcard.
 * Follow suit, else trump (also under-trump), else anything. Pot: every player antes; the successful Chratzer takes
 * ⅔ (all 4 tricks: everything), the other successful players share ⅓; if he fails, the successful others share the pot.
 * Failing pays into the pot (Chratzer double).
 */
import type { Card, Suit } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';

export interface ChConfig { players: 2 | 3 | 4 | 5 | 6 | 7; rounds: number; aiLevel: AiLevel[] }
export const DEFAULT_CH: ChConfig = { players: 4, rounds: 15, aiLevel: [2, 2, 2, 2, 2, 2] };
export function normalizeCh(c: Partial<ChConfig>): ChConfig {
  const v = { ...DEFAULT_CH, ...c };
  const a = Array.isArray(v.aiLevel) ? v.aiLevel.slice() : [];
  while (a.length < 6) a.push(2);
  v.aiLevel = a;
  return v;
}

export const ANTE = 3;
export type Bid = 'chratze' | 'mitgo' | 'weg';
export type ChPhase = 'bid' | 'exchange' | 'discard' | 'play' | 'roundEnd' | 'gameOver';
export interface ChPlay { seat: number; card: Card }
export interface ChEvent { seat: number; text: string; id: number }
export interface ChResult { chratzer: number; bids: (Bid | null)[]; tricks: number[]; delta: number[]; potAfter: number; success: boolean[]; hands0?: Card[][] }

export interface ChGame {
  config: ChConfig;
  phase: ChPhase;
  roundNo: number; // counted rounds (with a Chratzer)
  dealer: number;
  hands: Card[][];
  stock: Card[];
  upcard: Card;
  trump: Suit;
  bids: (Bid | null)[];
  bidTurn: number;
  chratzer: number | null;
  exOrder: number[]; // exchange order still to go
  turn: number;
  trick: ChPlay[];
  leader: number;
  tricks: number[];
  played: Card[];
  voids: Suit[][]; // seats known to be void in a suit (and without trump where noted)
  noTrump: boolean[]; // seat could not follow and did not trump → no trumps
  drawn: number[]; // cards exchanged per seat (public)
  sixSwapped: number | null;
  marks: number[];
  pot: number;
  results: ChResult[];
  finished: number[];
  events: ChEvent[];
  evId: number;
}

export const rankVal = (c: Card) => c.rank;
export const activeSeats = (g: ChGame) => g.bids.map((b, s) => (b === 'chratze' || b === 'mitgo' ? s : -1)).filter((s) => s >= 0);
const nextSeat = (g: ChGame, s: number) => (s + 1) % g.config.players;
function nextActive(g: ChGame, s: number): number {
  const act = activeSeats(g);
  for (let i = 1; i <= g.config.players; i++) { const t = (s + i) % g.config.players; if (act.includes(t)) return t; }
  return s;
}
function emit(g: ChGame, seat: number, text: string) { g.evId++; g.events = [...g.events.slice(-20), { seat, text, id: g.evId }]; }

export function newCh(config: ChConfig, rng: () => number = Math.random): ChGame {
  const n = config.players;
  const g = {
    config, phase: 'bid', roundNo: 0, dealer: Math.floor(rng() * n), hands: [], stock: [], upcard: { suit: 'S', rank: 6 }, trump: 'S',
    bids: [], bidTurn: 0, chratzer: null, exOrder: [], turn: 0, trick: [], leader: 0, tricks: [], played: [], voids: [], noTrump: [], drawn: [],
    sixSwapped: null, marks: new Array(n).fill(0), pot: 0, results: [], finished: [], events: [], evId: 0,
  } as ChGame;
  return dealCh(g, rng);
}

function dealCh(g: ChGame, rng: () => number): ChGame {
  const n = g.config.players;
  const d = shuffle(fullDeck(), rng);
  const hands: Card[][] = Array.from({ length: n }, () => []);
  for (let r = 0; r < 4; r++) for (let i = 1; i <= n; i++) hands[(g.dealer + i) % n].push(d.pop()!);
  const upcard = d.pop()!;
  let marks = g.marks, pot = g.pot;
  if (pot === 0) { marks = marks.map((m) => m - ANTE); pot = ANTE * n; } // ante when the pot is empty
  const first = (g.dealer + 1) % n;
  return {
    ...g, phase: 'bid', hands, stock: d, upcard, trump: upcard.suit, bids: new Array(n).fill(null), bidTurn: first, chratzer: null, exOrder: [],
    turn: first, trick: [], leader: first, tricks: new Array(n).fill(0), played: [], voids: Array.from({ length: n }, () => []),
    noTrump: new Array(n).fill(false), drawn: new Array(n).fill(0), sixSwapped: null, marks, pot, events: [],
  };
}

export function legalBids(g: ChGame): Bid[] {
  return g.chratzer === null ? ['chratze', 'mitgo', 'weg'] : ['mitgo', 'weg'];
}

export function chBid(g0: ChGame, bid: Bid, rng: () => number = Math.random): ChGame {
  if (g0.phase !== 'bid' || !legalBids(g0).includes(bid)) throw new Error('bad bid');
  const g: ChGame = { ...g0, bids: g0.bids.slice(), events: g0.events.slice() };
  const s = g.bidTurn;
  g.bids[s] = bid;
  if (bid === 'chratze') g.chratzer = s;
  emit(g, s, bid === 'chratze' ? 'Chratze!' : bid === 'mitgo' ? 'Mitgo' : 'Weg');
  if (s === g.dealer) {
    if (g.chratzer === null) {
      // nobody: redeal by the next dealer, pot stays
      return dealCh({ ...g, dealer: nextSeat(g, g.dealer) }, rng);
    }
    const order: number[] = [];
    let t = g.chratzer;
    for (let i = 0; i < g.config.players; i++) { if (g.bids[t] !== 'weg') order.push(t); t = nextSeat(g, t); }
    g.exOrder = order;
    g.phase = 'exchange';
    return g;
  }
  g.bidTurn = nextSeat(g, s);
  return g;
}

export const exchanger = (g: ChGame) => g.exOrder[0];
export const sixHolder = (g: ChGame) => g.hands.findIndex((h) => h.some((c) => c.suit === g.trump && c.rank === 6));

/** Swap the trump 6 for the upcard (only the current exchanger, once). */
export function chSwapSix(g0: ChGame): ChGame {
  const s = exchanger(g0);
  if (g0.phase !== 'exchange' || sixHolder(g0) !== s || g0.sixSwapped !== null || g0.upcard.rank === 6) throw new Error('no six');
  const six: Card = { suit: g0.trump, rank: 6 };
  const g: ChGame = { ...g0, events: g0.events.slice() };
  g.hands = g.hands.map((h, i) => (i === s ? h.map((c) => (sameCard(c, six) ? g0.upcard : c)) : h));
  g.upcard = six;
  g.sixSwapped = s;
  emit(g, s, 'tauscht die Trumpf-6');
  return g;
}

/** Exchange the given cards with the stock. All 4 → 5 new ones, then one is discarded (phase 'discard'). */
export function chExchange(g0: ChGame, cards: Card[]): ChGame {
  if (g0.phase !== 'exchange') throw new Error('not exchange');
  const s = exchanger(g0);
  const g: ChGame = { ...g0, stock: g0.stock.slice(), events: g0.events.slice(), drawn: g0.drawn.slice() };
  const k = Math.min(cards.length, g.stock.length);
  const give = cards.slice(0, k);
  let hand = g.hands[s].filter((c) => !give.some((x) => sameCard(x, c)));
  const extra = k === 4 && g.stock.length >= 5 ? 1 : 0;
  const newCards = g.stock.splice(g.stock.length - k - extra, k + extra);
  hand = [...hand, ...newCards];
  g.hands = g.hands.map((h, i) => (i === s ? hand : h));
  g.played = [...g.played]; // discards are out of play but not public
  g.drawn[s] = k;
  emit(g, s, k ? `tauscht ${k}` : 'behält');
  if (extra) { g.phase = 'discard'; return g; }
  return afterExchange(g);
}

export function chDiscard(g0: ChGame, card: Card): ChGame {
  if (g0.phase !== 'discard') throw new Error('not discard');
  const s = exchanger(g0);
  const g: ChGame = { ...g0, hands: g0.hands.map((h, i) => (i === s ? h.filter((c) => !sameCard(c, card)) : h)) };
  return afterExchange(g);
}

function afterExchange(g: ChGame): ChGame {
  g.exOrder = g.exOrder.slice(1);
  if (g.exOrder.length) { g.phase = 'exchange'; return g; }
  g.phase = 'play';
  g.leader = g.chratzer!;
  g.turn = g.chratzer!;
  return g;
}

export function chLegal(g: ChGame): Card[] {
  const hand = g.hands[g.turn];
  if (!g.trick.length) return hand;
  const led = g.trick[0].card.suit;
  const follow = hand.filter((c) => c.suit === led);
  if (follow.length) return follow;
  const tr = hand.filter((c) => c.suit === g.trump);
  return tr.length ? tr : hand;
}

export function trickWinner(trick: ChPlay[], trump: Suit): number {
  let best = 0;
  for (let i = 1; i < trick.length; i++) {
    const a = trick[best].card, b = trick[i].card;
    if (b.suit === a.suit ? b.rank > a.rank : b.suit === trump) best = i;
  }
  return trick[best].seat;
}

/** Mark changes for a finished round (also used by the AI). */
export function settle(g: ChGame): { delta: number[]; potAfter: number; success: boolean[] } {
  const n = g.config.players;
  const c = g.chratzer!;
  const act = activeSeats(g);
  const success = new Array(n).fill(false);
  for (const s of act) success[s] = g.tricks[s] >= (s === c ? 2 : 1);
  const delta = new Array(n).fill(0);
  let pot = g.pot;
  const others = act.filter((s) => s !== c && success[s]);
  if (success[c]) {
    if (g.tricks[c] === 4 || !others.length) { delta[c] += pot; pot = 0; }
    else {
      const big = Math.floor((pot * 2) / 3);
      const share = Math.floor((pot - big) / others.length);
      delta[c] += big;
      for (const s of others) delta[s] += share;
      pot -= big + share * others.length;
    }
  } else if (others.length) {
    const share = Math.floor(pot / others.length);
    for (const s of others) delta[s] += share;
    pot -= share * others.length;
  }
  for (const s of act) if (!success[s]) { const p = s === c ? 2 * ANTE : ANTE; delta[s] -= p; pot += p; }
  return { delta, potAfter: pot, success };
}

export function chPlay(g0: ChGame, card: Card): ChGame {
  if (g0.phase !== 'play' || !chLegal(g0).some((c) => sameCard(c, card))) throw new Error('illegal');
  const s = g0.turn;
  const g: ChGame = { ...g0, events: g0.events.slice(), voids: g0.voids.map((v) => v.slice()), noTrump: g0.noTrump.slice() };
  if (g.trick.length) {
    const led = g.trick[0].card.suit;
    if (card.suit !== led) {
      if (!g.voids[s].includes(led)) g.voids[s].push(led);
      if (card.suit !== g.trump) g.noTrump[s] = true;
    }
  }
  g.hands = g.hands.map((h, i) => (i === s ? h.filter((c) => !sameCard(c, card)) : h));
  g.trick = [...g.trick, { seat: s, card }];
  g.played = [...g.played, card];
  const act = activeSeats(g);
  if (g.trick.length < act.length) { g.turn = nextActive(g, s); return g; }
  const w = trickWinner(g.trick, g.trump);
  g.tricks = g.tricks.map((t, i) => (i === w ? t + 1 : t));
  g.trick = [];
  g.leader = w;
  g.turn = w;
  if (g.hands[w].length > 0) return g;
  // round over
  const { delta, potAfter, success } = settle(g);
  const marks = g.marks.map((m, i) => m + delta[i]);
  const res: ChResult = { chratzer: g.chratzer!, bids: g.bids.slice(), tricks: g.tricks.slice(), delta, potAfter, success };
  const ng: ChGame = { ...g, marks, pot: potAfter, results: [...g.results, res], roundNo: g.roundNo + 1, phase: 'roundEnd' };
  if (ng.roundNo >= g.config.rounds) {
    ng.finished = Array.from({ length: g.config.players }, (_, i) => i).sort((a, b) => marks[b] - marks[a] || a - b);
    ng.phase = 'gameOver';
  }
  return ng;
}

/** Last completed trick for display: not stored; the UI keeps it. */
export function nextChRound(g: ChGame, rng: () => number = Math.random): ChGame {
  return dealCh({ ...g, dealer: nextSeat(g, g.dealer) }, rng);
}

export const chActor = (g: ChGame) => (g.phase === 'bid' ? g.bidTurn : g.phase === 'exchange' || g.phase === 'discard' ? exchanger(g) : g.turn);
