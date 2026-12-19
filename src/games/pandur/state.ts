/**
 * Pandur (nach jassverzeichnis.ch/pandur-jass).
 * 24 cards (no 6, 7, 8), 3 active players with 8 cards each. With 4 players the dealer sits out.
 * One player takes the game (Übernehmer) and plays alone against the two others.
 * Bids: numbers (incl. expected weis/Stöck), Misère ohne/mit (no trick), Pandur ohne/mit (all tricks).
 * Made: the Übernehmer writes Schreibpunkte; failed: the others (incl. a passive dealer) inherit them.
 *
 * Internally the hand is played with local indices 0..2 (= active[0..2]); seats are 0..players-1.
 */
import type { Card } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import type { Mode, Weis } from '../schieber/rules';
import { bestWeis, compareWeis, findWeis, hasStoeck, idx36, legalCards, trickWinnerIndex } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState, WeisDecl } from '../schieber/state';
import { applyPlay, cloneHandState, effMode, handOver, newHandState, sortHand } from '../schieber/state';

export type SpecialKind = 'misereOhne' | 'misereMit' | 'pandurOhne' | 'pandurMit';
export type PBid = { kind: 'num'; n: number } | { kind: SpecialKind };

export interface PandurConfig {
  players: 3 | 4;
  minBid: number;
  bidStep: number;
  target: number;
  elimination: boolean; // play on for the ranks after the first reaches the target
  obenUnden: boolean; // Obenabe/Undenufe allowed for number bids
  vierBuurNell: boolean;
  aiLevel: AiLevel[]; // seats 1..3
}

export const DEFAULT_PANDUR: PandurConfig = {
  players: 3, minBid: 100, bidStep: 10, target: 21, elimination: true, obenUnden: false, vierBuurNell: true, aiLevel: [2, 2, 2],
};

export function normalizePandur(c: Partial<PandurConfig>): PandurConfig {
  const v = { ...DEFAULT_PANDUR, ...c };
  if (!Array.isArray(v.aiLevel) || v.aiLevel.length < 3) v.aiLevel = [2, 2, 2];
  return v;
}

export const PANDUR_DECK: Card[] = fullDeck().filter((c) => c.rank >= 9);

export const SPECIALS: SpecialKind[] = ['misereOhne', 'misereMit', 'pandurOhne', 'pandurMit'];
export const SPECIAL_NAMES: Record<SpecialKind, string> = {
  misereOhne: 'Misère ohne', misereMit: 'Misère mit', pandurOhne: 'Pandur ohne', pandurMit: 'Pandur mit',
};

export function bidRank(b: PBid): number {
  switch (b.kind) {
    case 'num': return b.n;
    case 'misereOhne': return 200.3;
    case 'misereMit': return 200.6;
    case 'pandurOhne': return 250.5;
    case 'pandurMit': return 1e9;
  }
}

export function bidLabel(b: PBid): string {
  return b.kind === 'num' ? String(b.n) : SPECIAL_NAMES[b.kind];
}

/** Schreibpunkte for a bid. */
export function writePoints(b: PBid): number {
  switch (b.kind) {
    case 'misereOhne': case 'misereMit': return 4;
    case 'pandurOhne': return 5;
    case 'pandurMit': return 6;
    default: return b.n < 150 ? 2 : b.n < 200 ? 3 : b.n < 250 ? 4 : b.n < 300 ? 5 : 6;
  }
}

export const isMisere = (b: PBid | null) => !!b && (b.kind === 'misereOhne' || b.kind === 'misereMit');
export const isPandur = (b: PBid | null) => !!b && (b.kind === 'pandurOhne' || b.kind === 'pandurMit');
/** Does the Übernehmer choose a trump suit (number bids and the "mit" contracts)? */
export const needsTrump = (b: PBid) => b.kind === 'num' || b.kind === 'misereMit' || b.kind === 'pandurMit';

export type PPhase = 'bid' | 'trump' | 'play' | 'handEnd' | 'gameOver';

export interface PandurResult {
  handNo: number;
  declarer: number;
  bid: PBid;
  mode: Mode;
  made: boolean;
  points: number; // number bids: tricks + weis + Stöck of the Übernehmer
  weis: number;
  stoeck: number;
  tricksTaken: number;
  write: number[]; // Schreibpunkte written per seat this hand
}

export interface PandurGame {
  config: PandurConfig;
  phase: PPhase;
  handNo: number;
  dealer: number;
  active: number[]; // seats playing this hand, in play order (active[0] = Vorhand)
  hands: Card[][]; // by seat
  // bidding
  bidTurn: number; // seat
  passed: boolean[]; // by seat
  high: PBid | null;
  highBidder: number | null;
  bidLog: { seat: number; bid: PBid | null }[];
  // play
  declarer: number | null; // seat
  mode: Mode | null;
  hs: HandState | null; // local indices
  weisDecl: WeisDecl[]; // local indices
  weisCounts: number; // weis points of the Übernehmer that count (0 unless he has the best weis)
  weisWinnerTeam: number | null;
  weisResolved: boolean;
  stoeck: number;
  lastTrick: CompletedTrick | null; // local indices
  scores: number[];
  finished: number[]; // seats in finishing order
  results: PandurResult[];
}

export const seatOf = (g: Pick<PandurGame, 'active'>, local: number) => g.active[local];
export const localOf = (g: Pick<PandurGame, 'active'>, seat: number) => g.active.indexOf(seat);
export const alive = (g: Pick<PandurGame, 'config' | 'finished'>) => Array.from({ length: g.config.players }, (_, s) => s).filter((s) => !g.finished.includes(s));

export function newPandur(config: PandurConfig, rng: () => number = Math.random): PandurGame {
  const g: PandurGame = {
    config, phase: 'bid', handNo: 0, dealer: Math.floor(rng() * config.players), active: [], hands: [], bidTurn: 0, passed: [], high: null,
    highBidder: null, bidLog: [], declarer: null, mode: null, hs: null, weisDecl: [], weisCounts: 0, weisWinnerTeam: null, weisResolved: false,
    stoeck: 0, lastTrick: null, scores: new Array(config.players).fill(0), finished: [], results: [],
  };
  return dealHand(g, rng);
}

function nextAlive(g: PandurGame, from: number): number {
  const al = alive(g);
  for (let k = 1; k <= g.config.players; k++) {
    const s = (from + k) % g.config.players;
    if (al.includes(s)) return s;
  }
  return from;
}

function dealHand(g: PandurGame, rng: () => number): PandurGame {
  const al = alive(g);
  const P = g.config.players;
  // play order counterclockwise from the dealer; with 4 alive players the dealer sits out
  const order: number[] = [];
  for (let k = 1; k <= P; k++) { const s = (g.dealer + k) % P; if (al.includes(s)) order.push(s); }
  const active = al.length >= 4 ? order.filter((s) => s !== g.dealer) : order;
  const d = shuffle(PANDUR_DECK, rng);
  const hands: Card[][] = Array.from({ length: P }, () => []);
  active.forEach((s, i) => { hands[s] = sortHand(d.slice(i * 8, i * 8 + 8), null); });
  return {
    ...g, phase: 'bid', active, hands, bidTurn: active[0], passed: new Array(P).fill(false), high: null, highBidder: null, bidLog: [],
    declarer: null, mode: null, hs: null, weisDecl: [], weisCounts: 0, weisWinnerTeam: null, weisResolved: false, stoeck: 0, lastTrick: null,
  };
}

export function nextPandurHand(g: PandurGame, rng: () => number = Math.random): PandurGame {
  return dealHand({ ...g, handNo: g.handNo + 1, dealer: nextAlive(g, g.dealer) }, rng);
}

/** Smallest legal number bid now. */
export function minNumBid(g: PandurGame): number {
  if (!g.high) return g.config.minBid;
  if (g.high.kind === 'num') return g.high.n + g.config.bidStep;
  return Math.floor(bidRank(g.high) / 10) * 10 + 10;
}

export function legalSpecials(g: PandurGame): SpecialKind[] {
  const r = g.high ? bidRank(g.high) : 0;
  return SPECIALS.filter((s) => bidRank({ kind: s }) > r);
}

export function pandurBid(g: PandurGame, bid: PBid | null, rng: () => number = Math.random): PandurGame {
  if (g.phase !== 'bid') throw new Error('not bid phase');
  const s = g.bidTurn;
  const passed = g.passed.slice();
  let { high, highBidder } = g;
  if (bid === null) passed[s] = true;
  else {
    if (bid.kind === 'num' ? bid.n < minNumBid(g) : !legalSpecials(g).includes(bid.kind)) throw new Error('bid too low');
    high = bid;
    highBidder = s;
  }
  const bidLog = [...g.bidLog, { seat: s, bid }];
  const still = g.active.filter((x) => !passed[x]);
  if (still.length === 0) return { ...dealHand(g, rng), bidLog: [] }; // nobody bids: redeal
  const done = high !== null && (high.kind === 'pandurMit' || (still.length === 1 && still[0] === highBidder));
  if (done) {
    const ng: PandurGame = { ...g, passed, high, highBidder, bidLog, declarer: highBidder };
    if (needsTrump(high!)) return { ...ng, phase: 'trump' };
    return startPlay(ng, { kind: 'obenabe' });
  }
  const li = g.active.indexOf(s);
  let t = (li + 1) % g.active.length;
  while (passed[g.active[t]]) t = (t + 1) % g.active.length;
  return { ...g, passed, high, highBidder, bidLog, bidTurn: g.active[t] };
}

export function trumpOptions(g: PandurGame): Mode[] {
  const hand = g.hands[g.declarer!];
  const suits = (['E', 'R', 'H', 'S'] as const).filter((s) => g.high!.kind === 'num' || hand.some((c) => c.suit === s));
  const m: Mode[] = suits.map((s) => ({ kind: 'trump', suit: s }));
  if (g.high!.kind === 'num' && g.config.obenUnden) m.push({ kind: 'obenabe' }, { kind: 'undenufe' });
  return m;
}

export function chooseTrump(g: PandurGame, mode: Mode): PandurGame {
  if (g.phase !== 'trump') throw new Error('not trump phase');
  return startPlay(g, mode);
}

function startPlay(g: PandurGame, mode: Mode): PandurGame {
  const decl = g.declarer!;
  const local = g.active.map((s) => g.hands[s]);
  const dl = localOf(g, decl);
  const teams = g.active.map((s) => (s === decl ? 0 : 1));
  const hs = newHandState(mode, local, dl, teams);
  for (const c of fullDeck()) if (c.rank < 9) hs.played[idx36(c)] = true; // not in the game
  let weisDecl: WeisDecl[] = [];
  let weisCounts = 0;
  let weisWinnerTeam: number | null = null;
  let stoeck = 0;
  if (g.high!.kind === 'num') {
    weisDecl = local.map((h, p) => ({ player: p, weis: findWeis(h, { vierBuurNell: g.config.vierBuurNell }) }));
    let best: Weis | null = null;
    let bestP = -1;
    for (let k = 0; k < 3; k++) {
      const b = bestWeis(weisDecl[k].weis, mode);
      if (b && (!best || compareWeis(b, best, mode) > 0)) { best = b; bestP = k; }
    }
    if (bestP >= 0) weisWinnerTeam = teams[bestP];
    if (bestP === dl) weisCounts = weisDecl[dl].weis.reduce((s, w) => s + w.points, 0);
    if (hasStoeck(local[dl], mode)) stoeck = 20;
  }
  return {
    ...g, phase: 'play', mode, hs, hands: g.hands.map((h) => sortHand(h, mode)), weisDecl, weisCounts, weisWinnerTeam, weisResolved: false, stoeck,
  };
}

/** Legal cards with the Pandur specials: Misère mit allows undertrumping; in the "mit" contracts the first lead is trump. */
export function pandurLegal(hs: HandState, bid: PBid): Card[] {
  const hand = hs.hands[hs.turn];
  const m = effMode(hs);
  if (hs.tricks.length === 0 && hs.trick.length === 0 && m.kind === 'trump' && (bid.kind === 'misereMit' || bid.kind === 'pandurMit')) {
    const tr = hand.filter((c) => c.suit === m.suit);
    if (tr.length) return tr;
  }
  if (bid.kind === 'misereMit' && hs.trick.length > 0) {
    const led = hs.trick[0].card.suit;
    if (!hand.some((c) => c.suit === led)) return hand.slice();
  }
  return legalCards(hand, hs.trick, m);
}

/** Has the contract already been decided before the last trick? (Misère: Übernehmer took a trick; Pandur: lost one.) */
export function decidedEarly(hs: HandState, bid: PBid): boolean {
  if (isMisere(bid)) return hs.tricks.some((t) => hs.teams[t.winner] === 0);
  if (isPandur(bid)) return hs.tricks.some((t) => hs.teams[t.winner] !== 0);
  return false;
}

export function declarerPoints(hs: HandState, weis: number, stoeck: number): number {
  return hs.points[0] + weis + stoeck;
}

export function contractMade(hs: HandState, bid: PBid, weis: number, stoeck: number): boolean {
  if (isMisere(bid)) return !hs.tricks.some((t) => hs.teams[t.winner] === 0);
  if (isPandur(bid)) return hs.tricks.every((t) => hs.teams[t.winner] === 0);
  return declarerPoints(hs, weis, stoeck) >= (bid as { n: number }).n;
}

export function playPandurCard(g0: PandurGame, card: Card): PandurGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: PandurGame = { ...g0, hs: cloneHandState(g0.hs) };
  const hs = g.hs!;
  if (!pandurLegal(hs, g.high!).some((c) => sameCard(c, card))) throw new Error('illegal card');
  applyPlayPandur(hs, card);
  g.hands = g.hands.map((h) => h.slice());
  g.active.forEach((s, i) => { g.hands[s] = hs.hands[i].slice(); });
  const ct = hs.trick.length === 0 ? hs.tricks[hs.tricks.length - 1] : null;
  if (ct) {
    g.lastTrick = ct;
    if (hs.tricks.length === 1) g.weisResolved = true;
    if (handOver(hs) || decidedEarly(hs, g.high!)) return finishHand(g);
  }
  return g;
}

/** applyPlay, but with the undertrumping rule of Misère mit the trick winner logic stays the same. */
export function applyPlayPandur(hs: HandState, card: Card): CompletedTrick | null {
  return applyPlay(hs, card);
}

function finishHand(g: PandurGame): PandurGame {
  const hs = g.hs!;
  const bid = g.high!;
  const decl = g.declarer!;
  const made = contractMade(hs, bid, g.weisCounts, g.stoeck);
  const wp = writePoints(bid);
  const P = g.config.players;
  const write = new Array(P).fill(0);
  const scores = g.scores.slice();
  const target = g.config.target;
  if (made) {
    write[decl] = wp;
    scores[decl] += wp;
  } else {
    for (const s of alive(g)) {
      if (s === decl) continue;
      const nv = Math.min(scores[s] + wp, Math.max(scores[s], target - 1)); // inherited points cannot reach the target
      write[s] = nv - scores[s];
      scores[s] = nv;
    }
  }
  const result: PandurResult = {
    handNo: g.handNo, declarer: decl, bid, mode: g.mode!, made, points: declarerPoints(hs, g.weisCounts, g.stoeck), weis: g.weisCounts,
    stoeck: g.stoeck, tricksTaken: hs.tricks.filter((t) => hs.teams[t.winner] === 0).length, write,
  };
  const finished = g.finished.slice();
  if (made && scores[decl] >= target && !finished.includes(decl)) finished.push(decl);
  const ng: PandurGame = { ...g, scores, results: [...g.results, result], finished };
  const remaining = alive(ng);
  const over = finished.length > 0 && (!g.config.elimination || remaining.length < 3);
  if (over) {
    // rank the rest by points
    const rest = remaining.sort((a, b) => scores[b] - scores[a]);
    return { ...ng, finished: [...finished, ...rest], phase: 'gameOver' };
  }
  return { ...ng, phase: 'handEnd' };
}

export function pandurActor(g: PandurGame): number | null {
  if (g.phase === 'bid') return g.bidTurn;
  if (g.phase === 'trump') return g.declarer;
  if (g.phase === 'play') return seatOf(g, g.hs!.turn);
  return null;
}

/** Current trick winner (local) or -1. */
export function currentWinner(hs: HandState): number {
  if (!hs.trick.length) return -1;
  return hs.trick[trickWinnerIndex(hs.trick, effMode(hs))].player;
}
