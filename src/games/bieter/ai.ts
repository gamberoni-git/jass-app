/**
 * Bieter computer players.
 * L1: rough bids from high cards, greedy play, never declines.
 * L2: bids from quick simulations of the first round, greedy-optimal discards, heuristic play with card memory.
 * L3: more simulations, Monte-Carlo trump/discard choice and card play (hidden cards sampled consistent with
 *     voids, revealed weis, the bottom card and — for the opponents — 6 unknown discarded cards).
 * No level reads hidden cards (other hands, hidden talon, discards of the König).
 */
import type { Card } from '../../core/cards';
import { fullDeck, shuffle } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { cardPoints, findWeis, hasStoeck, idx36, isTrump } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { applyPlay, handOver, newHandState } from '../schieber/state';
import { heuristicCard, level1Card, makeView, monteCarloCard, trumpScore, type AiView } from '../schieber/ai';
import type { BieterGame } from './state';
import { MODES_R1, minNextBid, resolveBieterWeis } from './state';

/** Calibrated (bench/bieter.bench.test.ts, L2 play): average points per later round (incl. weis/Stöck). */
const PER_ROUND = { weis: { king: 68, opp: 152 }, noWeis: { king: 49, opp: 113 } };

const budget = { cardMs: 350, cardSamples: 300, bidSamples: 60, bidMs: 700 };
export function setBieterBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

const pointsOf = (cs: Card[], m: Mode) => cs.reduce((s, c) => s + cardPoints(c, m), 0);

/** Greedily choose 6 cards to lay away from 16 for a given mode. */
export function chooseDiscards(hand: Card[], mode: Mode): { keep: Card[]; discards: Card[]; score: number } {
  let keep = hand.slice();
  const discards: Card[] = [];
  const obj = (k: Card[], d: Card[]) => trumpScore(k, mode) + 0.7 * pointsOf(d, mode);
  for (let r = 0; r < 6; r++) {
    let bi = 0;
    let bs = -Infinity;
    for (let i = 0; i < keep.length; i++) {
      const k = keep.slice(0, i).concat(keep.slice(i + 1));
      const s = obj(k, [...discards, keep[i]]);
      if (s > bs) { bs = s; bi = i; }
    }
    discards.push(keep[bi]);
    keep = keep.slice(0, bi).concat(keep.slice(bi + 1));
  }
  return { keep, discards, score: obj(keep, discards) };
}

export function heuristicModeAndDiscards(hand16: Card[]): { mode: Mode; discards: Card[] } {
  let best: { mode: Mode; discards: Card[]; score: number } | null = null;
  for (const m of MODES_R1) {
    const r = chooseDiscards(hand16, m);
    if (!best || r.score > best.score) best = { mode: m, discards: r.discards, score: r.score };
  }
  return { mode: best!.mode, discards: best!.discards };
}

function rolloutL2(h: HandState, king: number): void {
  while (!handOver(h)) applyPlay(h, heuristicCard(h, h.turn, king));
}

/** König's points of a first round played out with L2 (tricks + discards + match + weis + Stöck, minus opponents' weis/Stöck). */
function simulateFirstRound(hands: Card[][], king: number, mode: Mode, discards: Card[], cfgMatch: number, weisOn: boolean): { king: number; opp: number } {
  const teams = [0, 1, 2].map((p) => (p === king ? 0 : 1));
  const h = newHandState(mode, hands, king, teams);
  rolloutL2(h, king);
  let k = h.points[0] + pointsOf(discards, mode);
  let o = h.points[1];
  if (h.tricks.every((t) => t.winner === king)) { k = cfgMatch; o = 0; }
  else if (h.tricks.every((t) => t.winner !== king)) { o = cfgMatch; k = 0; }
  if (weisOn) {
    const decl = [0, 1, 2].map((p) => ({ player: p, weis: findWeis(hands[p]) }));
    const w = resolveBieterWeis(decl, mode, king, teams).points;
    k += w[0]; o += w[1];
  }
  const sp = hands.findIndex((x) => hasStoeck(x, mode));
  if (sp >= 0) { if (sp === king) k += 20; else o += 20; }
  return { king: k, opp: o };
}

/** Expected König points in round 1 if `seat` becomes König (sees own 10 + 3 open talon cards). */
export function estimateFirstRound(g: BieterGame, seat: number, level: AiLevel, rng: () => number): { king: number; opp: number } {
  const own = g.hands[seat];
  const open = g.talon.slice(3);
  const known = new Set([...own, ...open].map(idx36));
  const unknown = fullDeck().filter((c) => !known.has(idx36(c)));
  const samples = level === 3 ? budget.bidSamples : Math.max(12, budget.bidSamples / 4);
  let k = 0;
  let o = 0;
  let n = 0;
  const t0 = performance.now();
  while (n < samples && (n < 8 || performance.now() - t0 < (level === 3 ? budget.bidMs : budget.bidMs / 3))) {
    const sh = shuffle(unknown, rng);
    const hidden = sh.slice(0, 3);
    const others = [0, 1, 2].filter((p) => p !== seat);
    const hands: Card[][] = [];
    hands[seat] = [...own, ...open, ...hidden];
    hands[others[0]] = sh.slice(3, 13);
    hands[others[1]] = sh.slice(13, 23);
    const { mode, discards } = heuristicModeAndDiscards(hands[seat]);
    hands[seat] = hands[seat].filter((c) => !discards.some((d) => idx36(d) === idx36(c)));
    const r = simulateFirstRound(hands, seat, mode, discards, g.config.matchTotal, g.config.weis !== 'aus');
    k += r.king;
    o += r.opp;
    n++;
  }
  return { king: k / n, opp: o / n };
}

/** Highest bid this player would accept as König (expected König total when the opponents reach their target). */
export function maxBid(g: BieterGame, seat: number, level: AiLevel, rng: () => number = Math.random): number {
  if (level === 1) {
    let s = 0;
    for (const c of g.hands[seat]) s += c.rank === 14 ? 14 : c.rank === 11 ? 10 : c.rank === 13 ? 6 : c.rank === 9 ? 5 : 1;
    return Math.round((420 + s * 2.2) / 5) * 5;
  }
  const r = estimateFirstRound(g, seat, level, rng);
  const per = g.config.weis === 'jede' ? PER_ROUND.weis : PER_ROUND.noWeis;
  const kingPer = per.king;
  const oppPer = per.opp;
  const rounds = Math.max(0, (g.config.oppTarget - r.opp) / oppPer);
  // the König is short one partial round on average (the opponents finish mid-count)
  const expected = r.king + Math.max(0, rounds - 0.5) * kingPer;
  const margin = level === 3 ? 10 : 25;
  return expected - margin;
}

export function aiBid(g: BieterGame, level: AiLevel, rng: () => number = Math.random): number | null {
  const seat = g.bidTurn;
  const need = minNextBid(g);
  const limit = maxBid(g, seat, level, rng);
  if (limit < need) return null;
  // L1 jumps straight to its limit; L2/L3 bid the minimum and keep going
  if (level === 1) return Math.max(need, Math.floor(limit / g.config.bidStep) * g.config.bidStep);
  return need;
}

/** Round 1: mode choice and discards for the König. */
export function aiChooseModeAndDiscards(g: BieterGame, level: AiLevel, rng: () => number = Math.random): { mode: Mode; discards: Card[] } {
  const king = g.king!;
  const hand = g.hands[king];
  if (level === 1) {
    const counts = (['E', 'R', 'H', 'S'] as const).map((s) => hand.filter((c) => c.suit === s).length);
    const suit = (['E', 'R', 'H', 'S'] as const)[counts.indexOf(Math.max(...counts))];
    const mode: Mode = { kind: 'trump', suit };
    // lay away the lowest non-trumps
    const disc = hand.filter((c) => !isTrump(c, mode)).sort((a, b) => cardPoints(a, mode) - cardPoints(b, mode) || a.rank - b.rank).slice(0, 6);
    return { mode, discards: disc };
  }
  if (level === 2) return heuristicModeAndDiscards(hand);
  // L3: evaluate each mode's greedy discard by simulation (the 20 remaining cards are exactly the opponents' hands)
  const mine = new Set(hand.map(idx36));
  const rest = fullDeck().filter((c) => !mine.has(idx36(c)));
  const options = MODES_R1.map((m) => ({ mode: m, ...chooseDiscards(hand, m) }));
  options.sort((a, b) => b.score - a.score);
  const top = options.slice(0, 3);
  const tot = new Array(top.length).fill(0);
  const others = [0, 1, 2].filter((p) => p !== king);
  const t0 = performance.now();
  for (let n = 0; n < 120 && (n < 10 || performance.now() - t0 < budget.bidMs); n++) {
    const sh = shuffle(rest, rng);
    top.forEach((o, i) => {
      const hands: Card[][] = [];
      hands[king] = o.keep.slice();
      hands[others[0]] = sh.slice(0, 10);
      hands[others[1]] = sh.slice(10, 20);
      const r = simulateFirstRound(hands, king, o.mode, o.discards, g.config.matchTotal, g.config.weis !== 'aus');
      tot[i] += r.king - r.opp * 0.4;
    });
  }
  let best = 0;
  for (let i = 1; i < top.length; i++) if (tot[i] > tot[best]) best = i;
  return { mode: top[best].mode, discards: top[best].discards };
}

/** From round 2: does the König play (true) or decline (false)? */
export function aiKingPlays(g: BieterGame, level: AiLevel, rng: () => number = Math.random): boolean {
  if (level === 1) return true;
  const king = g.king!;
  const hand = g.hands[king];
  const mode = g.mode!;
  const known = new Set(hand.map(idx36));
  const bottomElsewhere = g.dealer !== king ? g.bottomCard : null;
  if (bottomElsewhere) known.add(idx36(bottomElsewhere));
  const unknown = fullDeck().filter((c) => !known.has(idx36(c)));
  const teams = [0, 1, 2].map((p) => (p === king ? 0 : 1));
  let pts = 0;
  let oppMatch = 0;
  const N = level === 3 ? 60 : 20;
  for (let n = 0; n < N; n++) {
    const sh = shuffle(unknown, rng);
    const hands: Card[][] = [];
    let k = 0;
    for (let p = 0; p < 3; p++) {
      if (p === king) { hands[p] = hand.slice(); continue; }
      const extra = p === g.dealer && bottomElsewhere ? [bottomElsewhere] : [];
      const need = 12 - extra.length;
      hands[p] = [...extra, ...sh.slice(k, k + need)];
      k += need;
    }
    const h = newHandState(mode, hands, g.forehand, teams);
    rolloutL2(h, king);
    if (h.tricks.every((t) => t.winner !== king)) oppMatch++;
    pts += h.points[0];
  }
  const expKing = pts / N;
  const pMatch = oppMatch / N;
  // declining gives the opponents declinePoints instead of (157 - König) and saves the match risk
  const playValue = expKing - pMatch * (g.config.matchTotal - 157);
  const declineCost = g.config.declinePoints - 157; // extra the opponents get when declining (0 by default)
  return playValue > -declineCost + 4;
}

function bieterView(g: BieterGame, seat: number): AiView {
  const view = makeView({
    hs: g.hs, chooser: g.king, weisResolved: g.weisResolved, weisWinnerTeam: g.weisSide, weisDecl: g.weisDecl, config: { matchBonus: 100 },
  }, seat);
  const hs = view.hs;
  if (seat === g.king) for (const c of g.discards) hs.played[idx36(c)] = true; // the König knows his discards
  if (g.bottomCard && g.dealer !== seat && !hs.played[idx36(g.bottomCard)] && !view.known[g.dealer].some((c) => idx36(c) === idx36(g.bottomCard!))) {
    view.known[g.dealer].push(g.bottomCard);
  }
  const playedCount = hs.played.filter(Boolean).length;
  const inHands = view.handSizes.reduce((s, x) => s + x, 0);
  view.dead = Math.max(0, 36 - playedCount - inHands);
  return view;
}

export function aiBieterCard(g: BieterGame, level: AiLevel, rng: () => number = Math.random): Card {
  const seat = g.hs!.turn;
  const view = bieterView(g, seat);
  if (level === 1) return level1Card(view.hs, seat, rng);
  if (level === 2) return heuristicCard(view.hs, seat, g.king!);
  return monteCarloCard(view, rng, budget.cardMs, budget.cardSamples);
}
