/**
 * Hose abe (nach jassverzeichnis.ch/hose-abe-jass).
 * Everybody has 3 cards, 3 lie open in the middle. On your turn swap 1 or all 3 cards with the middle, or knock
 * (then every other player has one more turn). Hand value = sum of one suit (6–9 pips, 10–K 10, Ass 11), three of a
 * kind 30.5, Ass + two pictures of one suit = Hose abe (31, ends the round at once). Lowest pays a stake (3 each);
 * without stake you "schwimmst", lowest again = out. Last one in wins.
 */
import type { Card, Suit } from '../../core/cards';
import { fullDeck, sameCard, shuffle, SUITS } from '../../core/cards';
import type { AiLevel } from '../schieber/state';

export interface HoseConfig {
  players: 2 | 3 | 4 | 5 | 6 | 7;
  fire: boolean; // Füür im Dach: three Asse, everybody else pays
  knockFrom2: boolean; // no knocking in the first circuit
  swap3Knock: boolean; // swapping all three counts as knocking
  under21: boolean; // everybody under 21 pays (if nobody: the lowest)
  loch: boolean; // 11 or less always pays
  knockerDouble: boolean; // a knocker who pays, pays two
  aiLevel: AiLevel[]; // seats 1..6
}
export const DEFAULT_HOSE: HoseConfig = { players: 4, fire: false, knockFrom2: false, swap3Knock: false, under21: false, loch: false, knockerDouble: false, aiLevel: [2, 2, 2, 2, 2, 2] };
export function normalizeHose(c: Partial<HoseConfig>): HoseConfig {
  const v = { ...DEFAULT_HOSE, ...c };
  const a = Array.isArray(v.aiLevel) ? v.aiLevel.slice() : [];
  while (a.length < 6) a.push(2);
  v.aiLevel = a;
  return v;
}

export const STAKES = 3;
export const pts = (c: Card) => (c.rank === 14 ? 11 : c.rank >= 10 ? 10 : c.rank);
export const isHose = (h: Card[]) => h.length === 3 && SUITS.some((s) => {
  const cs = h.filter((c) => c.suit === s);
  return cs.length === 3 && cs.filter((c) => c.rank === 14).length === 1 && cs.filter((c) => c.rank >= 10 && c.rank <= 13).length === 2;
});
export const isFire = (h: Card[]) => h.length === 3 && h.every((c) => c.rank === 14);

export function handValue(h: Card[]): number {
  if (isHose(h)) return 31;
  if (h.length === 3 && h[0].rank === h[1].rank && h[1].rank === h[2].rank) return 30.5;
  let best = 0;
  for (const s of SUITS) best = Math.max(best, h.filter((c) => c.suit === s).reduce((a, c) => a + pts(c), 0));
  return best;
}
export function bestSuit(h: Card[]): Suit {
  let bs: Suit = 'S', bv = -1;
  for (const s of SUITS) { const v = h.filter((c) => c.suit === s).reduce((a, c) => a + pts(c), 0); if (v > bv) { bv = v; bs = s; } }
  return bs;
}

export type HosePhase = 'dealer' | 'play' | 'roundEnd' | 'gameOver';
export interface HoseEvent { seat: number; text: string; id: number }
export interface HoseResult {
  hands: Card[][];
  values: number[];
  pay: number[]; // stakes paid by seat
  eliminated: number[];
  reason: 'knock' | 'hose' | 'fire' | 'auto';
  special: number | null; // seat with Hose abe / Füür im Dach
  knocker: number | null;
}

export interface HoseGame {
  config: HoseConfig;
  phase: HosePhase;
  roundNo: number;
  dealer: number;
  hands: Card[][];
  middle: Card[];
  stock: Card[];
  turn: number;
  knocker: number | null;
  turnsLeft: number; // after a knock
  moves: number; // turns taken this round
  taken: number[]; // turns taken this round per seat
  lives: number[];
  out: number[]; // eliminated in order
  results: HoseResult[];
  finished: number[]; // ranking at game end
  known: Record<string, number>; // cards publicly known to be in a hand (taken from the middle)
  events: HoseEvent[];
  evId: number;
}

const key = (c: Card) => `${c.suit}${c.rank}`;
export const aliveSeats = (g: Pick<HoseGame, 'config' | 'out'>) => Array.from({ length: g.config.players }, (_, s) => s).filter((s) => !g.out.includes(s));

function nextAlive(g: HoseGame, from: number): number {
  const n = g.config.players;
  for (let i = 1; i <= n; i++) { const s = (from + i) % n; if (!g.out.includes(s)) return s; }
  return from;
}

function emit(g: HoseGame, seat: number, text: string) { g.evId++; g.events = [...g.events.slice(-20), { seat, text, id: g.evId }]; }

export function newHose(config: HoseConfig, rng: () => number = Math.random): HoseGame {
  return dealHose({
    config, phase: 'dealer', roundNo: 0, dealer: Math.floor(rng() * config.players), hands: [], middle: [], stock: [], turn: 0, knocker: null,
    turnsLeft: 0, moves: 0, taken: [], lives: new Array(config.players).fill(STAKES), out: [], results: [], finished: [], known: {}, events: [], evId: 0,
  }, rng);
}

function dealHose(g: HoseGame, rng: () => number): HoseGame {
  const d = shuffle(fullDeck(), rng);
  const n = g.config.players;
  const hands: Card[][] = Array.from({ length: n }, () => []);
  for (let r = 0; r < 3; r++) for (let i = 1; i <= n; i++) { const s = (g.dealer + i) % n; if (!g.out.includes(s)) hands[s].push(d.pop()!); }
  const ng: HoseGame = { ...g, phase: 'dealer', hands, middle: [], stock: d, turn: g.dealer, knocker: null, turnsLeft: 0, moves: 0, taken: new Array(n).fill(0), known: {}, events: [] };
  // a Hose abe / Füür im Dach among the non-dealers must be shown at once
  return checkSpecial(ng, aliveSeats(ng).filter((s) => s !== g.dealer)) ?? ng;
}

/** Dealer: keep the hand (3 cards from the stock go open to the middle) or lay it open and take 3 new ones. */
export function hoseDealer(g0: HoseGame, keep: boolean): HoseGame {
  if (g0.phase !== 'dealer') throw new Error('not dealer phase');
  const g: HoseGame = { ...g0, events: g0.events.slice(), stock: g0.stock.slice() };
  const d = g.dealer;
  if (keep) { g.middle = [g.stock.pop()!, g.stock.pop()!, g.stock.pop()!]; emit(g, d, 'behält'); }
  else { g.middle = g.hands[d]; g.hands = g.hands.map((h, s) => (s === d ? [g.stock.pop()!, g.stock.pop()!, g.stock.pop()!] : h)); emit(g, d, 'legt offen hin'); }
  g.phase = 'play';
  g.turn = nextAlive(g, d);
  return checkSpecial(g, [d]) ?? g;
}

export const canKnock = (g: HoseGame) => g.phase === 'play' && g.knocker === null && !(g.config.knockFrom2 && g.moves < aliveSeats(g).length);

function checkSpecial(g: HoseGame, seats: number[]): HoseGame | null {
  for (const s of seats) {
    if (g.config.fire && isFire(g.hands[s])) return showdown(g, 'fire', s);
    if (isHose(g.hands[s])) return showdown(g, 'hose', s);
  }
  return null;
}

function afterMove(g: HoseGame): HoseGame {
  const me = g.turn;
  g.moves++;
  g.taken = g.taken.map((v, s) => (s === me ? v + 1 : v));
  const sp = checkSpecial(g, [me]);
  if (sp) return sp;
  if (g.knocker !== null && g.knocker !== me) {
    g.turnsLeft--;
    if (g.turnsLeft <= 0) return showdown(g, 'knock', null);
  }
  if (g.knocker === null && g.moves >= 3 * aliveSeats(g).length) return showdown(g, 'auto', null);
  g.turn = nextAlive(g, me);
  return g;
}

export function hoseSwap(g0: HoseGame, handCard: Card, midCard: Card): HoseGame {
  if (g0.phase !== 'play') throw new Error('not play');
  const me = g0.turn;
  if (!g0.hands[me].some((c) => sameCard(c, handCard)) || !g0.middle.some((c) => sameCard(c, midCard))) throw new Error('bad swap');
  const g: HoseGame = { ...g0, events: g0.events.slice(), known: { ...g0.known } };
  g.hands = g.hands.map((h, s) => (s === me ? h.map((c) => (sameCard(c, handCard) ? midCard : c)) : h));
  g.middle = g.middle.map((c) => (sameCard(c, midCard) ? handCard : c));
  delete g.known[key(handCard)];
  g.known[key(midCard)] = me;
  emit(g, me, 'tauscht 1');
  return afterMove(g);
}

export function hoseSwapAll(g0: HoseGame): HoseGame {
  if (g0.phase !== 'play') throw new Error('not play');
  const me = g0.turn;
  const g: HoseGame = { ...g0, events: g0.events.slice(), known: { ...g0.known } };
  const mine = g.hands[me];
  g.hands = g.hands.map((h, s) => (s === me ? g.middle.slice() : h));
  for (const c of mine) delete g.known[key(c)];
  for (const c of g.middle) g.known[key(c)] = me;
  g.middle = mine;
  if (g.config.swap3Knock && g.knocker === null) {
    g.knocker = me;
    g.turnsLeft = aliveSeats(g).length - 1;
    emit(g, me, 'tauscht alle – klopft');
  } else emit(g, me, 'tauscht alle');
  return afterMove(g);
}

export function hoseKnock(g0: HoseGame): HoseGame {
  if (!canKnock(g0)) throw new Error('cannot knock');
  const g: HoseGame = { ...g0, events: g0.events.slice() };
  g.knocker = g.turn;
  g.turnsLeft = aliveSeats(g).length - 1;
  emit(g, g.turn, 'klopft');
  if (g.turnsLeft <= 0) return showdown(g, 'knock', null);
  g.moves++;
  g.turn = nextAlive(g, g.turn);
  return g;
}

/** Who pays how many stakes. */
export function payments(cfg: HoseConfig, alive: number[], values: number[], reason: HoseResult['reason'], special: number | null, knocker: number | null): number[] {
  const pay = new Array(cfg.players).fill(0);
  if (reason === 'fire') { for (const s of alive) if (s !== special) pay[s] = 1; return pay; }
  const low = Math.min(...alive.map((s) => values[s]));
  let payers = alive.filter((s) => values[s] === low);
  if (cfg.under21) { const u = alive.filter((s) => values[s] < 21); if (u.length) payers = u; }
  if (cfg.loch) for (const s of alive) if (values[s] <= 11 && !payers.includes(s)) payers.push(s);
  for (const s of payers) pay[s] = cfg.knockerDouble && s === knocker ? 2 : 1;
  return pay;
}

function showdown(g: HoseGame, reason: HoseResult['reason'], special: number | null): HoseGame {
  const alive = aliveSeats(g);
  const values = g.hands.map((h) => (h.length ? handValue(h) : 0));
  const pay = payments(g.config, alive, values, reason, special, g.knocker);
  const lives = g.lives.slice();
  const elim: number[] = [];
  for (const s of alive) {
    for (let k = 0; k < pay[s]; k++) {
      if (lives[s] > 0) lives[s]--;
      else { if (!elim.includes(s)) elim.push(s); break; }
    }
  }
  // never eliminate everybody: then nobody goes out
  const eliminated = elim.length >= alive.length ? [] : elim;
  const out = [...g.out, ...eliminated];
  const res: HoseResult = { hands: g.hands.map((h) => h.slice()), values, pay, eliminated, reason, special, knocker: g.knocker };
  const ng: HoseGame = { ...g, lives, out, results: [...g.results, res], phase: 'roundEnd' };
  if (special !== null) emit(ng, special, reason === 'fire' ? 'Füür im Dach!' : 'Hose abe!');
  const left = aliveSeats(ng);
  if (left.length <= 1) {
    ng.finished = [...left, ...out.slice().reverse()];
    ng.phase = 'gameOver';
  }
  return ng;
}

export function nextHoseRound(g: HoseGame, rng: () => number = Math.random): HoseGame {
  return dealHose({ ...g, roundNo: g.roundNo + 1, dealer: nextAlive(g, g.dealer) }, rng);
}

export const hoseActor = (g: HoseGame) => (g.phase === 'dealer' ? g.dealer : g.turn);
