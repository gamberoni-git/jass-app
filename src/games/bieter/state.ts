/**
 * Bieter zu dritt (Luzerner Variante nach jassverzeichnis.ch).
 * Seats: 0 = you (bottom), 1 = right, 2 = left; play counterclockwise (0 -> 1 -> 2).
 * Side 0 = König, side 1 = the two opponents (they count together).
 */
import type { Card } from '../../core/cards';
import { deal, sameCard, shuffle, fullDeck } from '../../core/cards';
import type { Mode, Weis } from '../schieber/rules';
import { bestWeis, cardPoints, compareWeis, findWeis, hasStoeck, isTrump } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState, WeisDecl } from '../schieber/state';
import { applyPlay, cloneHandState, handOver, legalFor, newHandState, sortHand } from '../schieber/state';

export type WeisRule = 'jede' | 'erste' | 'aus';

export interface BieterConfig {
  minBid: number;
  bidStep: number;
  oppTarget: number;
  matchTotal: number; // a side taking every trick writes this instead of the trick points
  declinePoints: number; // opponents write this (+ Stöck) when the König declines
  weis: WeisRule;
  vierBuurNell: boolean;
  aiLevel: [AiLevel, AiLevel]; // right, left
}

export const DEFAULT_BIETER: BieterConfig = {
  minBid: 500, bidStep: 5, oppTarget: 1000, matchTotal: 257, declinePoints: 157, weis: 'jede', vierBuurNell: true, aiLevel: [2, 2],
};

export function normalizeBieter(c: Partial<BieterConfig>): BieterConfig {
  return { ...DEFAULT_BIETER, ...c };
}

export type BPhase = 'bid' | 'trump' | 'discard' | 'decline' | 'play' | 'handEnd' | 'gameOver';

export const MODES_R1: Mode[] = [
  { kind: 'trump', suit: 'E' }, { kind: 'trump', suit: 'R' }, { kind: 'trump', suit: 'H' }, { kind: 'trump', suit: 'S' },
  { kind: 'obenabe' }, { kind: 'undenufe' },
];

export interface BidEntry { player: number; bid: number | null }

export interface BieterResult {
  handNo: number;
  mode: Mode;
  declined: boolean;
  stoeck: [number, number];
  weis: [number, number];
  tricks: [number, number]; // incl. discards (round 1) and match
  match: number | null; // side that took every trick
  total: [number, number];
}

export interface BieterGame {
  config: BieterConfig;
  phase: BPhase;
  handNo: number; // 0 = first round (bidding + talon)
  dealer: number;
  forehand: number;
  // bidding
  bidTurn: number;
  highBid: number | null;
  highBidder: number | null;
  passed: boolean[];
  bidLog: BidEntry[];
  talon: Card[]; // 0..2 hidden, 3..5 open
  // game
  king: number | null;
  bid: number | null; // König's target
  hands: Card[][]; // current hands (sorted) for display before/while playing
  discards: Card[];
  mode: Mode | null;
  bottomCard: Card | null;
  hs: HandState | null;
  weisDecl: WeisDecl[];
  weisSide: number | null;
  weisResolved: boolean;
  stoeckPlayer: number | null;
  stoeckScored: boolean;
  declined: boolean;
  scores: [number, number];
  results: BieterResult[];
  lastTrick: CompletedTrick | null;
  winner: 0 | 1 | null;
}

export const sideOf = (g: Pick<BieterGame, 'king'>, p: number) => (p === g.king ? 0 : 1);

export function newBieter(config: BieterConfig, rng: () => number = Math.random): BieterGame {
  const g: BieterGame = {
    config, phase: 'bid', handNo: 0, dealer: Math.floor(rng() * 3), forehand: 0, bidTurn: 0, highBid: null, highBidder: null,
    passed: [false, false, false], bidLog: [], talon: [], king: null, bid: null, hands: [], discards: [], mode: null, bottomCard: null,
    hs: null, weisDecl: [], weisSide: null, weisResolved: false, stoeckPlayer: null, stoeckScored: false, declined: false,
    scores: [0, 0], results: [], lastTrick: null, winner: null,
  };
  return dealFirst(g, rng);
}

function dealFirst(g: BieterGame, rng: () => number): BieterGame {
  const d = shuffle(fullDeck(), rng);
  const hands = [0, 1, 2].map((p) => sortHand(d.slice(p * 10, p * 10 + 10), null));
  const forehand = (g.dealer + 1) % 3;
  return {
    ...g, phase: 'bid', forehand, bidTurn: forehand, highBid: null, highBidder: null, passed: [false, false, false], bidLog: [],
    talon: d.slice(30), hands, discards: [], mode: null, bottomCard: null, hs: null, lastTrick: null,
  };
}

/** Smallest legal bid right now. */
export function minNextBid(g: BieterGame): number {
  return g.highBid === null ? g.config.minBid : g.highBid + g.config.bidStep;
}

export function placeBid(g: BieterGame, amount: number | null, rng: () => number = Math.random): BieterGame {
  if (g.phase !== 'bid') throw new Error('not bid phase');
  const p = g.bidTurn;
  const passed = g.passed.slice();
  let { highBid, highBidder } = g;
  if (amount === null) passed[p] = true;
  else {
    if (amount < minNextBid(g)) throw new Error('bid too low');
    highBid = amount;
    highBidder = p;
  }
  const bidLog = [...g.bidLog, { player: p, bid: amount }];
  const active = [0, 1, 2].filter((q) => !passed[q]);
  if (active.length === 0) return { ...dealFirst({ ...g, dealer: g.dealer }, rng), bidLog: [] }; // nobody bid: redeal
  if (highBidder !== null && active.length === 1 && active[0] === highBidder) {
    const king = highBidder;
    const hands = g.hands.map((h) => h.slice());
    hands[king] = sortHand([...hands[king], ...g.talon], null);
    return { ...g, passed, bidLog, highBid, highBidder, king, bid: highBid, hands, phase: 'trump' };
  }
  let t = (p + 1) % 3;
  while (passed[t]) t = (t + 1) % 3;
  return { ...g, passed, bidLog, highBid, highBidder, bidTurn: t };
}

/** Round 1: the König chooses the game mode (before discarding). */
export function chooseBieterMode(g: BieterGame, mode: Mode): BieterGame {
  if (g.phase !== 'trump') throw new Error('not trump phase');
  const hands = g.hands.map((h) => sortHand(h, mode));
  return { ...g, mode, hands, phase: 'discard' };
}

/** Round 1: the König lays away 6 cards (they count for him). */
export function discard(g: BieterGame, cards: Card[]): BieterGame {
  if (g.phase !== 'discard' || g.king === null || !g.mode) throw new Error('not discard phase');
  if (cards.length !== 6) throw new Error('need 6 cards');
  const kh = g.hands[g.king];
  if (!cards.every((c) => kh.some((k) => sameCard(k, c)))) throw new Error('card not in hand');
  const hands = g.hands.map((h) => h.slice());
  hands[g.king] = kh.filter((k) => !cards.some((c) => sameCard(c, k)));
  return startPlay({ ...g, hands, discards: cards.slice() }, g.king);
}

function startPlay(g: BieterGame, leader: number): BieterGame {
  const mode = g.mode!;
  const teams = [0, 1, 2].map((p) => sideOf(g, p));
  const hs = newHandState(mode, g.hands, leader, teams);
  const weisOn = g.config.weis === 'jede' || (g.config.weis === 'erste' && g.handNo === 0);
  const weisDecl = weisOn ? [0, 1, 2].map((p) => ({ player: p, weis: findWeis(g.hands[p], { vierBuurNell: g.config.vierBuurNell }) })) : [];
  const sp = g.hands.findIndex((h) => hasStoeck(h, mode));
  return {
    ...g, hs, phase: 'play', weisDecl, weisSide: weisOn ? resolveBieterWeis(weisDecl, mode, leader, teams).side : null, weisResolved: false,
    stoeckPlayer: sp >= 0 ? sp : null, stoeckScored: false, declined: false, lastTrick: null,
  };
}

export function resolveBieterWeis(decl: WeisDecl[], mode: Mode, leader: number, teams: number[]): { side: number | null; points: [number, number] } {
  let best: Weis | null = null;
  let side: number | null = null;
  for (let k = 0; k < 3; k++) {
    const p = (leader + k) % 3;
    const d = decl.find((x) => x.player === p);
    if (!d) continue;
    const b = bestWeis(d.weis, mode);
    if (b && (!best || compareWeis(b, best, mode) > 0)) { best = b; side = teams[p]; }
  }
  const points: [number, number] = [0, 0];
  if (side !== null) for (const d of decl) if (teams[d.player] === side) points[side] += d.weis.reduce((s, w) => s + w.points, 0);
  return { side, points };
}

/** Mode from the bottom card: suit = trump, 6 = Undenufe, Ass = Obenabe. */
export function modeFromBottom(c: Card): Mode {
  if (c.rank === 6) return { kind: 'undenufe' };
  if (c.rank === 14) return { kind: 'obenabe' };
  return { kind: 'trump', suit: c.suit };
}

export function nextBieterHand(g: BieterGame, rng: () => number = Math.random): BieterGame {
  const dealer = (g.dealer + 1) % 3;
  const raw = deal(3, rng);
  const bottomCard = raw[dealer][raw[dealer].length - 1];
  const mode = modeFromBottom(bottomCard);
  const hands = raw.map((h) => sortHand(h, mode));
  return {
    ...g, handNo: g.handNo + 1, dealer, forehand: (dealer + 1) % 3, mode, bottomCard, hands, discards: [], talon: [],
    hs: null, weisDecl: [], weisSide: null, stoeckPlayer: null, stoeckScored: false, declined: false, lastTrick: null, phase: 'decline',
  };
}

/** From round 2 on: the König plays (true) or declines (false). */
export function decideKing(g: BieterGame, play: boolean): BieterGame {
  if (g.phase !== 'decline') throw new Error('not decline phase');
  if (play) return startPlay(g, g.forehand);
  // declined: opponents write declinePoints + their Stöck, König nothing
  const sp = g.hands.findIndex((h) => hasStoeck(h, g.mode!));
  const stoeck: [number, number] = [0, 0];
  if (sp >= 0 && sp !== g.king) stoeck[1] = 20;
  const ng: BieterGame = { ...g, declined: true, stoeckPlayer: sp >= 0 ? sp : null };
  return finishRound(ng, stoeck, [0, 0], [0, g.config.declinePoints], null);
}

/** Trick points per side for the current hand (incl. discards and match). */
export function sideTrickPoints(g: Pick<BieterGame, 'hs' | 'discards' | 'mode' | 'config'>): { pts: [number, number]; match: number | null } {
  const hs = g.hs!;
  const pts: [number, number] = [hs.points[0] ?? 0, hs.points[1] ?? 0];
  pts[0] += g.discards.reduce((s, c) => s + cardPoints(c, g.mode!), 0);
  let match: number | null = null;
  if (handOver(hs)) {
    for (const side of [0, 1]) {
      if (hs.tricks.every((t) => hs.teams[t.winner] === side)) {
        match = side;
        pts[side] = g.config.matchTotal;
        pts[1 - side] = 0;
      }
    }
  }
  return { pts, match };
}

export function playBieterCard(g0: BieterGame, card: Card): BieterGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: BieterGame = { ...g0, hs: cloneHandState(g0.hs) };
  const hs = g.hs!;
  const p = hs.turn;
  if (!legalFor(hs).some((c) => sameCard(c, card))) throw new Error('illegal card');
  const ct = applyPlay(hs, card);
  g.hands = hs.hands.map((h) => h.slice());
  if (g.stoeckPlayer === p && !g.stoeckScored && hs.mode.kind === 'trump' && isTrump(card, hs.mode) && (card.rank === 12 || card.rank === 13)) {
    const other = card.rank === 12 ? 13 : 12;
    if (!hs.hands[p].some((c) => isTrump(c, hs.mode) && c.rank === other)) g.stoeckScored = true;
  }
  if (ct) {
    g.lastTrick = ct;
    if (hs.tricks.length === 1) g.weisResolved = true;
    if (handOver(hs)) {
      const stoeck: [number, number] = [0, 0];
      if (g.stoeckScored && g.stoeckPlayer !== null) stoeck[hs.teams[g.stoeckPlayer]] = 20;
      const weis: [number, number] = g.weisDecl.length ? resolveBieterWeis(g.weisDecl, hs.mode, hs.tricks[0].leader, hs.teams).points : [0, 0];
      const { pts, match } = sideTrickPoints(g);
      return finishRound(g, stoeck, weis, pts, match);
    }
  }
  return g;
}

/** Write a round in the order Stöck, Weis, Stich; the first side reaching its target wins. */
function finishRound(g: BieterGame, stoeck: [number, number], weis: [number, number], tricks: [number, number], match: number | null): BieterGame {
  const scores: [number, number] = [g.scores[0], g.scores[1]];
  const target = [g.bid!, g.config.oppTarget];
  let winner: 0 | 1 | null = null;
  const write = (pts: [number, number], order: number[]) => {
    for (const s of order) {
      if (winner !== null) return;
      scores[s] += pts[s];
      if (scores[s] >= target[s]) winner = s as 0 | 1;
    }
  };
  write(stoeck, [0, 1]);
  write(weis, [0, 1]);
  // tricks: the side with more trick points this round is counted first
  write(tricks, tricks[0] >= tricks[1] ? [0, 1] : [1, 0]);
  const result: BieterResult = {
    handNo: g.handNo, mode: g.mode!, declined: g.declined, stoeck, weis, tricks, match,
    total: [stoeck[0] + weis[0] + tricks[0], stoeck[1] + weis[1] + tricks[1]],
  };
  return { ...g, scores, winner, results: [...g.results, result], phase: winner === null ? 'handEnd' : 'gameOver' };
}

/** Who must act now (bid, choose, discard, decline, play), or null. */
export function actor(g: BieterGame): number | null {
  switch (g.phase) {
    case 'bid': return g.bidTurn;
    case 'trump': case 'discard': case 'decline': return g.king;
    case 'play': return g.hs!.turn;
    default: return null;
  }
}
