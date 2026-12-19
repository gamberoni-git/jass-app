/**
 * Tschau Sepp (nach jassverzeichnis.ch/tschau-sepp-jassen-lernen).
 * Shedding game: play a card of the same suit or the same rank. Specials: 8 skip, 7 next draws 2 (pass on with a 7),
 * Under wish a suit (on anything), Ass next must follow the suit, 10/Banner reverse, 6 swap a card with someone.
 * "Tschau" before the second-to-last card (forgot: +2), "Sepp" before the last (forgot: +4, play goes on).
 * Points: remaining cards (Ass 11, K 4, O 3, U 20, 10 10, rest pips); reaching the limit (200) loses.
 */
import type { Card, Suit } from '../../core/cards';
import { fullDeck, sameCard, shuffle, SUITS } from '../../core/cards';
import type { AiLevel } from '../schieber/state';

export interface TSConfig {
  players: 2 | 3 | 4 | 5;
  cards: 5 | 6 | 7;
  mode: 'points' | 'kids';
  loseAt: number;
  drawnPlayNow: boolean; // drawn card may be played right away
  noUnderOnUnder: boolean;
  aiLevel: AiLevel[]; // seats 1..4
}

export const DEFAULT_TS: TSConfig = { players: 4, cards: 5, mode: 'points', loseAt: 200, drawnPlayNow: true, noUnderOnUnder: false, aiLevel: [2, 2, 2, 2] };

export function normalizeTS(c: Partial<TSConfig>): TSConfig {
  const v = { ...DEFAULT_TS, ...c };
  const a = Array.isArray(v.aiLevel) ? v.aiLevel.slice() : [];
  while (a.length < 4) a.push(2);
  v.aiLevel = a;
  if (v.players === 5 && v.cards === 7) v.cards = 6;
  return v;
}

export const UNDER = 11;
export const isUnder = (c: Card) => c.rank === UNDER;

export function tsCardPoints(c: Card): number {
  switch (c.rank) {
    case 14: return 11;
    case 13: return 4;
    case 12: return 3;
    case 11: return 20;
    default: return c.rank;
  }
}
export const handPoints = (h: Card[]) => h.reduce((s, c) => s + tsCardPoints(c), 0);

export type TSPhase = 'play' | 'wish' | 'swap' | 'handEnd' | 'gameOver';
export interface TSEvent { seat: number; text: string; id: number }

export interface TSResult { winner: number; points: number[] /* by seat */; order: number[] }

export interface TSGame {
  config: TSConfig;
  phase: TSPhase;
  handNo: number;
  dealer: number;
  hands: Card[][];
  stock: Card[];
  discard: Card[]; // last = top
  turn: number;
  dir: 1 | -1;
  wish: Suit | null;
  pendingDraw: number; // stacked 7s
  aceSuit: Suit | null; // the current player must follow this suit (after an Ass)
  drawn: Card | null; // card drawn this turn (may still be played)
  out: number[]; // finished this round (in order)
  scores: number[];
  results: TSResult[];
  finished: number[]; // game over: ranking (best first)
  events: TSEvent[];
  evId: number;
  /** cards whose holder is publicly known (swap): idx -> seat */
  known: Record<string, number>;
  /** suits a player is known not to hold (drew while that suit was required) */
  voids: Suit[][];
}

const key = (c: Card) => `${c.suit}${c.rank}`;

export function newTS(config: TSConfig, rng: () => number = Math.random): TSGame {
  const P = config.players;
  return dealTS({
    config, phase: 'play', handNo: 0, dealer: Math.floor(rng() * P), hands: [], stock: [], discard: [], turn: 0, dir: 1,
    wish: null, pendingDraw: 0, aceSuit: null, drawn: null, out: [], scores: new Array(P).fill(0), results: [], finished: [],
    events: [], evId: 0, known: {}, voids: [],
  }, rng);
}

function dealTS(g: TSGame, rng: () => number): TSGame {
  const P = g.config.players;
  const d = shuffle(fullDeck(), rng);
  const hands: Card[][] = Array.from({ length: P }, () => []);
  for (let r = 0; r < g.config.cards; r++) for (let k = 1; k <= P; k++) hands[(g.dealer + k) % P].push(d.pop()!);
  const top = d.pop()!;
  return {
    ...g, phase: 'play', hands, stock: d, discard: [top], turn: (g.dealer + 1) % P, dir: 1, wish: null, pendingDraw: 0, aceSuit: null,
    drawn: null, out: [], known: {}, voids: Array.from({ length: P }, () => []),
  };
}

export function nextTSHand(g: TSGame, rng: () => number = Math.random): TSGame {
  return dealTS({ ...g, handNo: g.handNo + 1, dealer: (g.dealer + 1) % g.config.players, events: [] }, rng);
}

export const topCard = (g: TSGame) => g.discard[g.discard.length - 1];
export const inRound = (g: TSGame) => Array.from({ length: g.config.players }, (_, s) => s).filter((s) => !g.out.includes(s));

function nextSeat(g: TSGame, from: number, steps = 1): number {
  const P = g.config.players;
  let s = from;
  for (let i = 0; i < steps; i++) {
    do { s = (s + g.dir + P) % P; } while (g.out.includes(s) && s !== from);
  }
  return s;
}

/** The suit the current player has to match (wish / ace) or null for normal matching. */
export function requiredSuit(g: TSGame): Suit | null { return g.aceSuit ?? g.wish; }

export function isLegal(g: TSGame, c: Card): boolean {
  const top = topCard(g);
  if (g.pendingDraw > 0) return c.rank === 7;
  if (isUnder(c)) return !(g.config.noUnderOnUnder && isUnder(top));
  const req = requiredSuit(g);
  if (req) return c.suit === req;
  return c.suit === top.suit || c.rank === top.rank;
}

export function tsLegal(g: TSGame): Card[] {
  if (g.phase !== 'play') return [];
  const hand = g.hands[g.turn];
  if (g.drawn) return g.config.drawnPlayNow && isLegal(g, g.drawn) ? [g.drawn] : [];
  return hand.filter((c) => isLegal(g, c));
}

function emit(g: TSGame, seat: number, text: string) {
  g.evId++;
  g.events = [...g.events.slice(-20), { seat, text, id: g.evId }];
}

function drawCards(g: TSGame, seat: number, n: number, rng: () => number): Card[] {
  const got: Card[] = [];
  for (let i = 0; i < n; i++) {
    if (g.stock.length === 0) {
      if (g.discard.length <= 1) break;
      const top = g.discard[g.discard.length - 1];
      g.stock = shuffle(g.discard.slice(0, -1), rng);
      g.discard = [top];
      for (const c of g.stock) delete g.known[key(c)];
    }
    const c = g.stock.pop()!;
    got.push(c);
  }
  g.hands = g.hands.map((h, s) => (s === seat ? [...h, ...got] : h));
  return got;
}

function endTurn(g: TSGame, skip = 0) {
  g.drawn = null;
  g.turn = nextSeat(g, g.turn, 1 + skip);
}

function finishPlayer(g: TSGame, seat: number): TSGame {
  g.out = [...g.out, seat];
  const P = g.config.players;
  const alive = inRound(g);
  if (g.config.mode === 'points') {
    const points = g.hands.map((h, s) => (s === seat ? 0 : handPoints(h)));
    const scores = g.scores.map((v, s) => v + points[s]);
    const res: TSResult = { winner: seat, points, order: [seat] };
    const ng: TSGame = { ...g, scores, results: [...g.results, res], phase: 'handEnd' };
    if (scores.some((v) => v >= g.config.loseAt)) {
      ng.finished = Array.from({ length: P }, (_, s) => s).sort((a, b) => scores[a] - scores[b] || a - b);
      ng.phase = 'gameOver';
    }
    return ng;
  }
  if (alive.length <= 1) {
    const order = [...g.out, ...alive];
    return { ...g, results: [...g.results, { winner: order[0], points: new Array(P).fill(0), order }], finished: order, phase: 'gameOver' };
  }
  return g;
}

/** Play a card. `said` = the player announced Tschau / Sepp (only relevant for the last two cards). */
export function tsPlay(g0: TSGame, card: Card, said: boolean, rng: () => number = Math.random): TSGame {
  if (g0.phase !== 'play') throw new Error('not play');
  if (!tsLegal(g0).some((c) => sameCard(c, card))) throw new Error('illegal');
  const g: TSGame = { ...g0, events: g0.events.slice(), known: { ...g0.known } };
  const me = g.turn;
  g.hands = g.hands.map((h, s) => (s === me ? h.filter((c) => !sameCard(c, card)) : h));
  g.discard = [...g.discard, card];
  delete g.known[key(card)];
  g.wish = null;
  g.aceSuit = null;
  g.drawn = null;
  const left = g.hands[me].length;
  if (left === 1) {
    if (said) emit(g, me, 'Tschau!');
    else { drawCards(g, me, 2, rng); emit(g, me, 'Tschau vergessen: +2'); }
  } else if (left === 0) {
    if (said) {
      emit(g, me, 'Sepp!');
      const f = finishPlayer(g, me);
      if (f.phase !== 'play') return f;
      Object.assign(g, f);
    } else {
      drawCards(g, me, 4, rng);
      emit(g, me, 'Sepp vergessen: +4');
    }
  }
  switch (card.rank) {
    case 7: g.pendingDraw += 2; endTurn(g); return g;
    case 8: { const sk = nextSeat(g, me); if (sk !== me) emit(g, sk, 'setzt aus'); endTurn(g, 1); return g; }
    case 10: g.dir = (g.dir === 1 ? -1 : 1); emit(g, me, 'Richtungswechsel'); endTurn(g); return g;
    case 14: endTurn(g); g.aceSuit = card.suit; return g;
    case 11:
      if (g.hands[me].length === 0) { g.wish = card.suit; endTurn(g); return g; }
      g.phase = 'wish'; return g;
    case 6:
      if (g.hands[me].length > 0 && inRound(g).some((s) => s !== me && g.hands[s].length > 0)) { g.phase = 'swap'; return g; }
      endTurn(g); return g;
    default: endTurn(g); return g;
  }
}

export function tsWish(g0: TSGame, suit: Suit): TSGame {
  if (g0.phase !== 'wish') throw new Error('not wish');
  const g: TSGame = { ...g0, events: g0.events.slice(), phase: 'play', wish: suit };
  emit(g, g.turn, `wish:${suit}`);
  endTurn(g);
  return g;
}

/** 6: give `give` to `target` and take a random card of theirs. target null = no swap. */
export function tsSwap(g0: TSGame, target: number | null, give: Card | null, rng: () => number = Math.random): TSGame {
  if (g0.phase !== 'swap') throw new Error('not swap');
  const g: TSGame = { ...g0, events: g0.events.slice(), phase: 'play', known: { ...g0.known } };
  const me = g.turn;
  if (target !== null && give) {
    const th = g.hands[target];
    const take = th[Math.floor(rng() * th.length)];
    g.hands = g.hands.map((h, s) => {
      if (s === me) return [...h.filter((c) => !sameCard(c, give)), take];
      if (s === target) return [...h.filter((c) => !sameCard(c, take)), give];
      return h;
    });
    g.known[key(give)] = target;
    g.voids = g.voids.map((v, s) => (s === target ? v.filter((x) => x !== give.suit) : v));
    emit(g, me, 'Tauscht eine Karte');
  }
  endTurn(g);
  return g;
}

/** Draw: penalty draw (7s) ends the turn; otherwise draw one, which may be played (or pass). */
export function tsDraw(g0: TSGame, rng: () => number = Math.random): TSGame {
  if (g0.phase !== 'play' || g0.drawn) throw new Error('cannot draw');
  const g: TSGame = { ...g0, events: g0.events.slice(), known: { ...g0.known } };
  const me = g.turn;
  if (g.pendingDraw > 0) {
    const n = g.pendingDraw;
    g.pendingDraw = 0;
    drawCards(g, me, n, rng);
    emit(g, me, `+${n}`);
    endTurn(g);
    return g;
  }
  const req = requiredSuit(g);
  if (req) g.voids = g.voids.map((v, s) => (s === me && !v.includes(req) ? [...v, req] : v));
  const got = drawCards(g, me, 1, rng);
  emit(g, me, got.length ? 'zieht' : 'kann nicht ziehen');
  if (got.length === 0) { g.aceSuit = null; endTurn(g); return g; }
  g.drawn = got[0];
  if (!(g.config.drawnPlayNow && isLegal(g, got[0]))) { g.aceSuit = null; endTurn(g); }
  return g;
}

/** Keep the drawn card and end the turn. */
export function tsPass(g0: TSGame): TSGame {
  if (g0.phase !== 'play' || !g0.drawn) throw new Error('cannot pass');
  const g: TSGame = { ...g0 };
  g.aceSuit = null;
  endTurn(g);
  return g;
}

export const needsCall = (g: TSGame, seat: number) => g.hands[seat].length <= 2;

/** Best wish for a hand: most frequent non-Under suit. */
export function bestSuit(hand: Card[]): Suit {
  const cnt: Record<Suit, number> = { S: 0, H: 0, R: 0, E: 0 };
  for (const c of hand) if (!isUnder(c)) cnt[c.suit] += 1 + tsCardPoints(c) / 40;
  return SUITS.slice().sort((a, b) => cnt[b] - cnt[a])[0];
}
