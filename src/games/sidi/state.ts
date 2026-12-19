/**
 * Sidi Barani (Sidi Barrani): Schieber with bidding.
 * 4 players, partners opposite (teams 0: seats 0/2, 1: seats 1/3). A bid = points + mode.
 * Bids count tricks incl. last-trick 5 and match; Weis and Stöck are written extra.
 * Contract made: the bidding team writes bid (× double/kontern) on top; else the opponents do.
 */
import type { Card } from '../../core/cards';
import { deal, sameCard } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { findWeis, hasStoeck, isTrump, teamOf } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState, WeisDecl } from '../schieber/state';
import { applyPlay, cloneHandState, handOver, legalFor, newHandState, resolveWeis, sortHand } from '../schieber/state';

export interface SidiConfig {
  minBid: number;
  bidStep: number;
  target: number;
  matchTotal: 157 | 257;
  obenUnden: boolean;
  doubling: boolean; // Doppeln (×2) and Kontern (×4)
  weis: boolean;
  vierBuurNell: boolean;
  aiLevel: [AiLevel, AiLevel, AiLevel]; // right, partner, left
}

export const DEFAULT_SIDI: SidiConfig = {
  minBid: 50, bidStep: 5, target: 2000, matchTotal: 157, obenUnden: false, doubling: true, weis: true, vierBuurNell: true, aiLevel: [2, 2, 2],
};

export function normalizeSidi(c: Partial<SidiConfig>): SidiConfig {
  return { ...DEFAULT_SIDI, ...c };
}

export function sidiModes(c: SidiConfig): Mode[] {
  const m: Mode[] = [{ kind: 'trump', suit: 'E' }, { kind: 'trump', suit: 'R' }, { kind: 'trump', suit: 'H' }, { kind: 'trump', suit: 'S' }];
  if (c.obenUnden) m.push({ kind: 'obenabe' }, { kind: 'undenufe' });
  return m;
}

export type SPhase = 'bid' | 'kontern' | 'play' | 'handEnd' | 'gameOver';

export interface Bid { amount: number; mode: Mode }
export type BidAction = { type: 'bid'; bid: Bid } | { type: 'pass' } | { type: 'double' };
export interface BidEntry { player: number; action: BidAction }

export interface SidiResult {
  mode: Mode;
  declarer: number;
  bid: number;
  factor: number; // 1, 2 (gedoppelt), 4 (gekontert)
  made: boolean;
  cardPoints: [number, number];
  weis: [number, number];
  stoeck: [number, number];
  bonus: [number, number];
  match: number | null;
  total: [number, number];
}

export interface SidiGame {
  config: SidiConfig;
  phase: SPhase;
  handNo: number;
  dealer: number;
  forehand: number;
  hands: Card[][];
  // bidding
  bidTurn: number;
  high: Bid | null;
  declarer: number | null;
  passesInRow: number;
  bidLog: BidEntry[];
  factor: number;
  doubler: number | null;
  // play
  hs: HandState | null;
  weisDecl: WeisDecl[];
  weisResolved: boolean;
  weisWinnerTeam: number | null;
  stoeckPlayer: number | null;
  stoeckScored: boolean;
  scores: [number, number];
  results: SidiResult[];
  lastTrick: CompletedTrick | null;
  winner: number | null;
}

export function newSidi(config: SidiConfig, rng: () => number = Math.random): SidiGame {
  const g: SidiGame = {
    config, phase: 'bid', handNo: 0, dealer: Math.floor(rng() * 4), forehand: 0, hands: [], bidTurn: 0, high: null, declarer: null,
    passesInRow: 0, bidLog: [], factor: 1, doubler: null, hs: null, weisDecl: [], weisResolved: false, weisWinnerTeam: null,
    stoeckPlayer: null, stoeckScored: false, scores: [0, 0], results: [], lastTrick: null, winner: null,
  };
  return dealHand(g, rng);
}

function dealHand(g: SidiGame, rng: () => number): SidiGame {
  const hands = deal(4, rng).map((h) => sortHand(h, null));
  const forehand = (g.dealer + 1) % 4;
  return {
    ...g, phase: 'bid', hands, forehand, bidTurn: forehand, high: null, declarer: null, passesInRow: 0, bidLog: [], factor: 1, doubler: null,
    hs: null, weisDecl: [], weisResolved: false, weisWinnerTeam: null, stoeckPlayer: null, stoeckScored: false, lastTrick: null,
  };
}

export function nextSidiHand(g: SidiGame, rng: () => number = Math.random): SidiGame {
  return dealHand({ ...g, handNo: g.handNo + 1, dealer: (g.dealer + 1) % 4 }, rng);
}

export function maxBid(c: SidiConfig): number {
  return c.matchTotal;
}

export function minNextBid(g: SidiGame): number {
  return g.high === null ? g.config.minBid : g.high.amount + g.config.bidStep;
}

/** Bids allowed for the current bidder: amounts from minNextBid to the maximum in steps (plus the maximum itself). */
export function bidAmounts(g: SidiGame): number[] {
  const res: number[] = [];
  const max = maxBid(g.config);
  for (let a = minNextBid(g); a < max; a += g.config.bidStep) res.push(a);
  if (minNextBid(g) <= max) res.push(max);
  return res;
}

export function canDouble(g: SidiGame): boolean {
  return g.config.doubling && g.phase === 'bid' && g.declarer !== null && teamOf(g.declarer) !== teamOf(g.bidTurn);
}

export function sidiBid(g: SidiGame, action: BidAction, rng: () => number = Math.random): SidiGame {
  if (g.phase !== 'bid') throw new Error('not bid phase');
  const p = g.bidTurn;
  const bidLog = [...g.bidLog, { player: p, action }];
  if (action.type === 'double') {
    if (!canDouble(g)) throw new Error('cannot double');
    return { ...g, bidLog, factor: 2, doubler: p, phase: 'kontern' };
  }
  if (action.type === 'pass') {
    const passesInRow = g.passesInRow + 1;
    if (g.high === null && passesInRow >= 4) return dealHand({ ...g, dealer: (g.dealer + 1) % 4 }, rng); // all passed: next dealer
    if (g.high !== null && passesInRow >= 3) return startPlay({ ...g, bidLog, passesInRow });
    return { ...g, bidLog, passesInRow, bidTurn: (p + 1) % 4 };
  }
  const { amount, mode } = action.bid;
  if (amount < minNextBid(g) || amount > maxBid(g.config)) throw new Error('illegal bid amount');
  if (!sidiModes(g.config).some((m) => JSON.stringify(m) === JSON.stringify(mode))) throw new Error('mode not allowed');
  const ng: SidiGame = { ...g, bidLog, high: { amount, mode }, declarer: p, passesInRow: 0, bidTurn: (p + 1) % 4 };
  if (amount >= maxBid(g.config)) return startPlay(ng);
  return ng;
}

/** After a double, the declarer's team may kontern (×4). */
export function sidiKontern(g: SidiGame, kontern: boolean): SidiGame {
  if (g.phase !== 'kontern') throw new Error('not kontern phase');
  return startPlay({ ...g, factor: kontern ? 4 : 2, bidLog: kontern ? [...g.bidLog, { player: g.declarer!, action: { type: 'double' } }] : g.bidLog });
}

function startPlay(g: SidiGame): SidiGame {
  const mode = g.high!.mode;
  const hs = newHandState(mode, g.hands, g.declarer!);
  const weisDecl = g.config.weis ? [0, 1, 2, 3].map((p) => ({ player: p, weis: findWeis(g.hands[p], { vierBuurNell: g.config.vierBuurNell }) })) : [];
  const sp = g.hands.findIndex((h) => hasStoeck(h, mode));
  return {
    ...g, phase: 'play', hs, hands: g.hands.map((h) => sortHand(h, mode)), weisDecl, weisResolved: false,
    weisWinnerTeam: g.config.weis ? resolveWeis(weisDecl, mode, g.declarer!).team : null, stoeckPlayer: sp >= 0 ? sp : null, stoeckScored: false,
  };
}

/** Card points per team incl. last trick and match (match total replaces the trick points of the match team). */
export function sidiCardPoints(hs: HandState, matchTotal: number): { pts: [number, number]; match: number | null } {
  const pts: [number, number] = [hs.points[0], hs.points[1]];
  let match: number | null = null;
  if (handOver(hs)) {
    for (const t of [0, 1]) if (hs.tricks.every((x) => teamOf(x.winner) === t)) { match = t; pts[t] = matchTotal; pts[1 - t] = 0; }
  }
  return { pts, match };
}

export function playSidiCard(g0: SidiGame, card: Card): SidiGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: SidiGame = { ...g0, hs: cloneHandState(g0.hs) };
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
    if (handOver(hs)) return finishHand(g);
  }
  return g;
}

function finishHand(g: SidiGame): SidiGame {
  const hs = g.hs!;
  const { pts, match } = sidiCardPoints(hs, g.config.matchTotal);
  const weis: [number, number] = g.config.weis ? resolveWeis(g.weisDecl, hs.mode, g.declarer!).points : [0, 0];
  const stoeck: [number, number] = [0, 0];
  if (g.stoeckScored && g.stoeckPlayer !== null) stoeck[teamOf(g.stoeckPlayer)] = 20;
  const dt = teamOf(g.declarer!);
  const made = pts[dt] >= g.high!.amount;
  const bonus: [number, number] = [0, 0];
  bonus[made ? dt : 1 - dt] = g.high!.amount * g.factor;
  const total: [number, number] = [pts[0] + weis[0] + stoeck[0] + bonus[0], pts[1] + weis[1] + stoeck[1] + bonus[1]];
  const scores: [number, number] = [g.scores[0] + total[0], g.scores[1] + total[1]];
  const result: SidiResult = {
    mode: hs.mode, declarer: g.declarer!, bid: g.high!.amount, factor: g.factor, made, cardPoints: pts, weis, stoeck, bonus, match, total,
  };
  let winner: number | null = null;
  if ((scores[0] >= g.config.target || scores[1] >= g.config.target) && scores[0] !== scores[1]) winner = scores[0] > scores[1] ? 0 : 1;
  return { ...g, scores, results: [...g.results, result], winner, phase: winner === null ? 'handEnd' : 'gameOver' };
}

export function sidiActor(g: SidiGame): number | null {
  if (g.phase === 'bid') return g.bidTurn;
  if (g.phase === 'kontern') return g.declarer;
  if (g.phase === 'play') return g.hs!.turn;
  return null;
}
