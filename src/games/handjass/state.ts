/**
 * Handjass (nach pagat.com/jass/handjass.html): every player for himself.
 * 4 players: 9 cards each, the dealer's last card is turned up and is trump.
 * Fewer players (3 by option, or after players retired): a blind hand / stock; its top card is turned up and the
 * holder of the trump 6 may exchange it for that card.
 * Before the first lead each player may drop out. The two best players get a stroke, below 26 points a potato (−1).
 * Who reaches the target retires; the last one left loses.
 * Internally hands are played with local indices 0..k-1 (= playing[0..k-1]).
 */
import type { Card } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import type { Mode, Weis } from '../schieber/rules';
import { bestWeis, compareWeis, findWeis, hasStoeck, isTrump } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState, WeisDecl } from '../schieber/state';
import { applyPlay, cloneHandState, handOver, legalFor, newHandState, sortHand } from '../schieber/state';

export interface HandjassConfig {
  players: 3 | 4;
  target: number; // strokes
  potatoLimit: number; // below this a potato
  allowDrop: boolean;
  vierBuurNell: boolean;
  aiLevel: AiLevel[]; // seats 1..3
}

export const DEFAULT_HANDJASS: HandjassConfig = { players: 4, target: 7, potatoLimit: 26, allowDrop: true, vierBuurNell: true, aiLevel: [2, 2, 2] };

export function normalizeHandjass(c: Partial<HandjassConfig>): HandjassConfig {
  const v = { ...DEFAULT_HANDJASS, ...c };
  if (!Array.isArray(v.aiLevel) || v.aiLevel.length < 3) v.aiLevel = [2, 2, 2];
  return v;
}

export type HPhase = 'swap' | 'drop' | 'play' | 'handEnd' | 'gameOver';

export interface HandjassResult {
  handNo: number;
  mode: Mode;
  playing: number[]; // seats that played
  points: number[]; // by seat (null-ish 0 for others)
  strokes: number[]; // by seat
  walkover: number | null; // seat that won because everybody else dropped
}

export interface HandjassGame {
  config: HandjassConfig;
  phase: HPhase;
  handNo: number;
  dealer: number;
  order: number[]; // alive seats in play order, order[0] = Vorhand
  hands: Card[][]; // by seat
  turned: Card;
  turnedOwner: number | null; // seat holding the turned card (4 players: the dealer), null = lies on the blind
  swapSeat: number | null; // holder of the trump 6 who may exchange
  swappedIn: Card | null; // the turned card taken by swapSeat (known to everybody)
  dropTurn: number; // index into order
  dropped: boolean[]; // by seat
  playing: number[]; // seats that play this hand (local order)
  hs: HandState | null;
  weisDecl: WeisDecl[]; // local
  weisWinner: number | null; // local index of the player whose weis counts
  weisResolved: boolean;
  stoeckPlayer: number | null; // local
  stoeckScored: boolean;
  lastTrick: CompletedTrick | null;
  strokes: number[];
  finished: number[]; // seats in retiring order; the loser is appended last
  results: HandjassResult[];
}

export const aliveSeats = (g: Pick<HandjassGame, 'config' | 'finished'>) =>
  Array.from({ length: g.config.players }, (_, s) => s).filter((s) => !g.finished.includes(s));
export const seatOfLocal = (g: Pick<HandjassGame, 'playing'>, l: number) => g.playing[l];
export const localOfSeat = (g: Pick<HandjassGame, 'playing'>, s: number) => g.playing.indexOf(s);
export const trumpMode = (c: Card): Mode => ({ kind: 'trump', suit: c.suit });

export function newHandjass(config: HandjassConfig, rng: () => number = Math.random): HandjassGame {
  const g = {
    config, phase: 'drop', handNo: 0, dealer: Math.floor(rng() * config.players), order: [], hands: [], turned: { suit: 'E', rank: 6 },
    turnedOwner: null, swapSeat: null, swappedIn: null, dropTurn: 0, dropped: [], playing: [], hs: null, weisDecl: [], weisWinner: null, weisResolved: false,
    stoeckPlayer: null, stoeckScored: false, lastTrick: null, strokes: new Array(config.players).fill(0), finished: [], results: [],
  } as HandjassGame;
  return dealHand(g, rng);
}

function dealHand(g: HandjassGame, rng: () => number): HandjassGame {
  const P = g.config.players;
  const al = aliveSeats(g);
  const order: number[] = [];
  for (let k = 1; k <= P; k++) { const s = (g.dealer + k) % P; if (al.includes(s)) order.push(s); }
  const d = shuffle(fullDeck(), rng);
  const hands: Card[][] = Array.from({ length: P }, () => []);
  order.forEach((s, i) => { hands[s] = d.slice(i * 9, i * 9 + 9); });
  let turned: Card;
  let turnedOwner: number | null;
  let swapSeat: number | null = null;
  if (order.length === 4) {
    turned = hands[g.dealer][8];
    turnedOwner = g.dealer;
  } else {
    turned = d[order.length * 9]; // top card of the blind / stock
    turnedOwner = null;
    if (turned.rank !== 6) {
      const s = order.find((x) => hands[x].some((c) => c.suit === turned.suit && c.rank === 6));
      swapSeat = s ?? null;
    }
  }
  const mode = trumpMode(turned);
  const base: HandjassGame = {
    ...g, order, hands: hands.map((h) => sortHand(h, mode)), turned, turnedOwner, swapSeat, swappedIn: null, dropTurn: 0, dropped: new Array(P).fill(false),
    playing: [], hs: null, weisDecl: [], weisWinner: null, weisResolved: false, stoeckPlayer: null, stoeckScored: false, lastTrick: null,
    phase: swapSeat !== null ? 'swap' : 'drop',
  };
  return base.phase === 'drop' ? afterDropStep(base) : base;
}

export function nextHandjassHand(g: HandjassGame, rng: () => number = Math.random): HandjassGame {
  const al = aliveSeats(g);
  let d = g.dealer;
  for (let k = 1; k <= g.config.players; k++) { const s = (g.dealer + k) % g.config.players; if (al.includes(s)) { d = s; break; } }
  return dealHand({ ...g, handNo: g.handNo + 1, dealer: d }, rng);
}

/** The holder of the trump 6 exchanges it for the turned card (or not). */
export function decideSwap(g: HandjassGame, swap: boolean): HandjassGame {
  if (g.phase !== 'swap' || g.swapSeat === null) throw new Error('not swap phase');
  const s = g.swapSeat;
  const hands = g.hands.map((h) => h.slice());
  let turned = g.turned;
  if (swap) {
    const six = hands[s].find((c) => c.suit === g.turned.suit && c.rank === 6)!;
    hands[s] = sortHand([...hands[s].filter((c) => !sameCard(c, six)), g.turned], trumpMode(g.turned));
    turned = six;
  }
  return afterDropStep({ ...g, hands, turned, turnedOwner: null, phase: 'drop', swapSeat: swap ? s : null, swappedIn: swap ? g.turned : null });
}

/** Who must decide about dropping now (seat), or null. */
export function dropDecider(g: HandjassGame): number | null {
  return g.phase === 'drop' ? g.order[g.dropTurn] : null;
}

function stillIn(g: HandjassGame): number[] {
  return g.order.filter((s) => !g.dropped[s]);
}

/** Skip the decision when dropping is off or when only one player could still play. */
function afterDropStep(g: HandjassGame): HandjassGame {
  if (!g.config.allowDrop) return startPlay(g, g.order);
  let ng = g;
  while (ng.dropTurn < ng.order.length) {
    const undecidedLeft = ng.order.length - ng.dropTurn;
    const inNow = stillIn(ng).length;
    // the last undecided player when all the others dropped: he wins without playing
    if (undecidedLeft === 1 && inNow === 1) return walkover(ng, ng.order[ng.dropTurn]);
    return ng;
  }
  const playing = stillIn(ng);
  if (playing.length === 1) return walkover(ng, playing[0]);
  return startPlay(ng, playing);
}

export function decideDrop(g: HandjassGame, drop: boolean): HandjassGame {
  if (g.phase !== 'drop') throw new Error('not drop phase');
  const s = g.order[g.dropTurn];
  const dropped = g.dropped.slice();
  dropped[s] = drop;
  const ng = { ...g, dropped, dropTurn: g.dropTurn + 1 };
  if (ng.dropTurn >= ng.order.length) {
    const playing = stillIn(ng);
    if (playing.length === 1) return walkover(ng, playing[0]);
    if (playing.length === 0) return walkover(ng, ng.order[ng.order.length - 1]);
    return startPlay(ng, playing);
  }
  return afterDropStep(ng);
}

function walkover(g: HandjassGame, seat: number): HandjassGame {
  const strokes = new Array(g.config.players).fill(0);
  strokes[seat] = 2;
  return record(g, { handNo: g.handNo, mode: trumpMode(g.turned), playing: [seat], points: new Array(g.config.players).fill(0), strokes, walkover: seat });
}

function startPlay(g: HandjassGame, playing: number[]): HandjassGame {
  const mode = trumpMode(g.turned);
  const local = playing.map((s) => g.hands[s]);
  const teams = playing.map((_, i) => i);
  const hs = newHandState(mode, local, 0, teams);
  hs.points = new Array(playing.length).fill(0) as [number, number];
  const weisDecl = local.map((h, i) => ({ player: i, weis: findWeis(h, { vierBuurNell: g.config.vierBuurNell }) }));
  let best: Weis | null = null;
  let weisWinner: number | null = null;
  for (let i = 0; i < local.length; i++) {
    const b = bestWeis(weisDecl[i].weis, mode);
    if (b && (!best || compareWeis(b, best, mode) > 0)) { best = b; weisWinner = i; }
  }
  const sp = local.findIndex((h) => hasStoeck(h, mode));
  return {
    ...g, phase: 'play', playing, hs, weisDecl, weisWinner, weisResolved: false, stoeckPlayer: sp >= 0 ? sp : null, stoeckScored: false, lastTrick: null,
  };
}

/** Points per local player so far (tricks, weis once resolved, Stöck once shown). */
export function localPoints(g: Pick<HandjassGame, 'hs' | 'weisDecl' | 'weisWinner' | 'weisResolved' | 'stoeckPlayer' | 'stoeckScored'>, final = false): number[] {
  const hs = g.hs!;
  const pts = hs.teams.map((t) => hs.points[t] ?? 0);
  if ((g.weisResolved || final) && g.weisWinner !== null) pts[g.weisWinner] += g.weisDecl[g.weisWinner].weis.reduce((s, w) => s + w.points, 0);
  if ((g.stoeckScored || final) && g.stoeckPlayer !== null) pts[g.stoeckPlayer] += 20;
  return pts;
}

/** Strokes for final points (local order). Top two (one if only two play) get +1, below the limit −1. Ties for a stroke place: no stroke. */
export function strokesFor(pts: number[], potatoLimit: number): number[] {
  const n = pts.length;
  const places = n >= 3 ? 2 : 1;
  const res = pts.map((p) => {
    const atLeast = pts.filter((q) => q >= p).length;
    if (atLeast <= places) return 1;
    return p < potatoLimit ? -1 : 0;
  });
  if (n >= 3) {
    const potatoes = res.filter((r) => r === -1).length;
    if (potatoes === n - 1) return res.map((r) => (r === -1 ? -1 : 2));
  } else if (n === 2 && pts.every((p) => p < potatoLimit)) return [-1, -1];
  return res;
}

export function playHandjassCard(g0: HandjassGame, card: Card): HandjassGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: HandjassGame = { ...g0, hs: cloneHandState(g0.hs) };
  const hs = g.hs!;
  const p = hs.turn;
  if (!legalFor(hs).some((c) => sameCard(c, card))) throw new Error('illegal card');
  const ct = applyPlay(hs, card);
  g.hands = g.hands.map((h) => h.slice());
  g.playing.forEach((s, i) => { g.hands[s] = hs.hands[i].slice(); });
  if (g.stoeckPlayer === p && !g.stoeckScored && hs.mode.kind === 'trump' && isTrump(card, hs.mode) && (card.rank === 12 || card.rank === 13)) {
    const other = card.rank === 12 ? 13 : 12;
    if (!hs.hands[p].some((c) => isTrump(c, hs.mode) && c.rank === other)) g.stoeckScored = true;
  }
  if (ct) {
    g.lastTrick = ct;
    if (hs.tricks.length === 1) g.weisResolved = true;
    if (handOver(hs)) {
      const lp = localPoints(g, true);
      const ls = strokesFor(lp, g.config.potatoLimit);
      const points = new Array(g.config.players).fill(0);
      const strokes = new Array(g.config.players).fill(0);
      g.playing.forEach((s, i) => { points[s] = lp[i]; strokes[s] = ls[i]; });
      return record(g, { handNo: g.handNo, mode: hs.mode, playing: g.playing, points, strokes, walkover: null });
    }
  }
  return g;
}

function record(g: HandjassGame, r: HandjassResult): HandjassGame {
  const strokes = g.strokes.map((v, s) => v + r.strokes[s]);
  const finished = g.finished.slice();
  // retire in order of strokes (more first)
  const newly = aliveSeats(g).filter((s) => strokes[s] >= g.config.target).sort((a, b) => strokes[b] - strokes[a]);
  finished.push(...newly);
  const ng: HandjassGame = { ...g, strokes, finished, results: [...g.results, r] };
  const left = aliveSeats(ng);
  if (left.length <= 1) return { ...ng, finished: [...finished, ...left], phase: 'gameOver' };
  return { ...ng, phase: 'handEnd' };
}

export function handjassActor(g: HandjassGame): number | null {
  if (g.phase === 'swap') return g.swapSeat;
  if (g.phase === 'drop') return dropDecider(g);
  if (g.phase === 'play') return g.playing[g.hs!.turn];
  return null;
}
