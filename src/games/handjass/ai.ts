/**
 * Handjass computer players (everybody for himself).
 * L1: drops only very weak hands at random, greedy play.
 * L2: drop decision from quick simulations (expected strokes), heuristic play with card memory.
 * L3: more simulations, Monte-Carlo card play that maximises expected strokes (top two, avoid the potato).
 * Hidden cards are sampled, never read; the turned trump card is used where it is public.
 */
import type { Card } from '../../core/cards';
import { fullDeck, shuffle } from '../../core/cards';
import { idx36 } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { applyPlay, handOver, newHandState } from '../schieber/state';
import { heuristicCard, level1Card, makeView, monteCarloCard, trumpScore } from '../schieber/ai';
import type { Weis } from '../schieber/rules';
import { findWeis, bestWeis, compareWeis, hasStoeck } from '../schieber/rules';
import type { HandjassGame } from './state';
import { dropDecider, localPoints, strokesFor, trumpMode } from './state';

const budget = { cardMs: 350, cardSamples: 300, dropSamples: 60, dropMs: 500 };
export function setHandjassBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

const policy = (h: HandState) => heuristicCard(h, h.turn, -1);

function finalPoints(hands: Card[][], h: HandState, mode: ReturnType<typeof trumpMode>): number[] {
  const pts = h.teams.map((t) => h.points[t] ?? 0);
  let best: Weis | null = null;
  let bw = -1;
  hands.forEach((hand, i) => {
    const b = bestWeis(findWeis(hand), mode);
    if (b && (!best || compareWeis(b, best, mode) > 0)) { best = b; bw = i; }
  });
  if (bw >= 0) pts[bw] += findWeis(hands[bw]).reduce((s, w) => s + w.points, 0);
  const sp = hands.findIndex((x) => hasStoeck(x, mode));
  if (sp >= 0) pts[sp] += 20;
  return pts;
}

/** Expected strokes for the deciding player if he plays (assuming everybody not yet dropped plays). */
export function expectedStrokes(g: HandjassGame, seat: number, level: AiLevel, rng: () => number): number {
  const mode = trumpMode(g.turned);
  const players = g.order.filter((s) => !g.dropped[s]);
  const me = players.indexOf(seat);
  const own = g.hands[seat];
  const knownElsewhere: Card[] = [];
  if (g.turnedOwner !== null && g.turnedOwner !== seat) knownElsewhere.push(g.turned);
  if (g.swappedIn && g.swapSeat !== seat) knownElsewhere.push(g.swappedIn);
  const excluded = new Set([...own, ...knownElsewhere].map(idx36));
  if (g.turnedOwner === null) excluded.add(idx36(g.turned)); // lies open on the blind
  const pool = fullDeck().filter((c) => !excluded.has(idx36(c)));
  const N = level === 3 ? budget.dropSamples : Math.max(12, budget.dropSamples / 4);
  let tot = 0;
  let n = 0;
  const t0 = performance.now();
  while (n < N && (n < 8 || performance.now() - t0 < (level === 3 ? budget.dropMs : budget.dropMs / 3))) {
    const sh = shuffle(pool, rng);
    let k = 0;
    const hands = players.map((s, i) => {
      if (i === me) return own.slice();
      const fixed: Card[] = [];
      if (g.turnedOwner === s) fixed.push(g.turned);
      if (g.swappedIn && g.swapSeat === s) fixed.push(g.swappedIn);
      const rest = sh.slice(k, k + 9 - fixed.length);
      k += 9 - fixed.length;
      return [...fixed, ...rest];
    });
    const h = newHandState(mode, hands, 0, players.map((_, i) => i));
    h.points = new Array(players.length).fill(0) as [number, number];
    while (!handOver(h)) applyPlay(h, policy(h));
    tot += strokesFor(finalPoints(hands, h, mode), g.config.potatoLimit)[me];
    n++;
  }
  return tot / n;
}

const DROP_T = -0.5; // bolder than break-even (-0.05): computers stay in more often
export function aiDrop(g: HandjassGame, level: AiLevel, rng: () => number = Math.random): boolean {
  const seat = dropDecider(g)!;
  if (level === 1) return trumpScore(g.hands[seat], trumpMode(g.turned)) < 0 && rng() < 0.5;
  return expectedStrokes(g, seat, level, rng) < DROP_T;
}

export function aiSwap(): boolean {
  return true; // the turned card is always at least as good as the 6
}

export function aiHandjassCard(g: HandjassGame, level: AiLevel, rng: () => number = Math.random): Card {
  const hs = g.hs!;
  const me = hs.turn;
  const view = makeView({ hs, chooser: -1, weisResolved: g.weisResolved, weisWinnerTeam: g.weisWinner, weisDecl: g.weisDecl, config: { matchBonus: 0 } }, me);
  const v = view.hs;
  // public cards: the turned card (with the dealer, or open on the blind), the swapped-in card
  const pushKnown = (seat: number | null, c: Card) => {
    if (v.played[idx36(c)]) return;
    const l = seat === null ? -1 : g.playing.indexOf(seat);
    if (l === me) return;
    if (l >= 0) { if (!view.known[l].some((x) => idx36(x) === idx36(c))) view.known[l].push(c); } else v.played[idx36(c)] = true; // out of play
  };
  if (g.turnedOwner !== null) pushKnown(g.turnedOwner, g.turned);
  else pushKnown(null, g.turned);
  if (g.swappedIn && g.swapSeat !== null) pushKnown(g.swapSeat, g.swappedIn);
  const playedCount = v.played.filter(Boolean).length;
  view.dead = Math.max(0, 36 - playedCount - view.handSizes.reduce((s, x) => s + x, 0));
  if (level === 1) return level1Card(v, me, rng);
  if (level === 2) return heuristicCard(v, me, -1);
  const evalFn = (sim: HandState) => {
    // only public information: weis after the first trick, Stöck once shown (or my own)
    const weisWinner = g.weisResolved ? g.weisWinner : null;
    const stoeckPlayer = g.stoeckScored || g.stoeckPlayer === me ? g.stoeckPlayer : null;
    const pts = localPoints({ hs: sim, weisDecl: g.weisDecl, weisWinner, weisResolved: true, stoeckPlayer, stoeckScored: true }, true);
    return strokesFor(pts, g.config.potatoLimit)[me] * 40 + pts[me] * 0.3;
  };
  return monteCarloCard(view, rng, budget.cardMs, budget.cardSamples, evalFn, policy);
}
