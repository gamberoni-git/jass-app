/**
 * Differenzler computer players. Every player plays for himself and tries to hit his prediction.
 * L1: rough prediction from high cards, plays greedily while below the prediction.
 * L2: prediction from quick simulations; card play steers towards the prediction (take or avoid points).
 * L3: prediction picks the target with the smallest expected miss; card play by Monte Carlo
 *     (hidden cards sampled consistent with voids and the revealed trump card).
 */
import type { Card } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import { beats, cardPoints, isTrump, legalCards, rankStrength, trickWinnerIndex, idx36 } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { applyPlay, cloneHandState, effMode, handOver, newHandState } from '../schieber/state';
import { sampleHands, type AiView } from '../schieber/ai';
import type { DiffGame } from './state';
import { predictor } from './state';

function pointsOf(hs: HandState): number[] {
  const pts = [0, 0, 0, 0];
  for (const t of hs.tricks) pts[t.winner] += t.points;
  return pts;
}

function outside(hs: HandState, seat: number): Card[] {
  const mine = new Set(hs.hands[seat].map(idx36));
  return fullDeck().filter((c) => !hs.played[idx36(c)] && !mine.has(idx36(c)));
}

/** Policy that steers towards `target` points for `seat`. */
export function diffPolicy(hs: HandState, seat: number, target: number): Card {
  const m = effMode(hs);
  const legal = legalCards(hs.hands[seat], hs.trick, m);
  if (legal.length === 1) return legal[0];
  const mine = pointsOf(hs)[seat];
  const need = target - mine;
  const out = outside(hs, seat);
  const isBock = (c: Card) => !out.some((o) => o.suit === c.suit && rankStrength(o, m) > rankStrength(c, m)) &&
    (isTrump(c, m) || !out.some((o) => isTrump(o, m)) || c.suit === (hs.trick[0]?.card.suit ?? c.suit));
  const tricksLeft = 9 - hs.tricks.length;
  const lastBonus = tricksLeft === 1 ? 5 : 0;
  const byStrength = (a: Card, b: Card) => rankStrength(a, m) - rankStrength(b, m) + (isTrump(a, m) ? 50 : 0) - (isTrump(b, m) ? 50 : 0);

  if (hs.trick.length === 0) {
    if (need > 4) {
      const bocks = legal.filter(isBock);
      if (bocks.length) {
        // prefer a bock whose own points fit what we still need
        return bocks.sort((a, b) => Math.abs(need - cardPoints(a, m) - 8) - Math.abs(need - cardPoints(b, m) - 8))[0];
      }
      return legal.slice().sort((a, b) => cardPoints(a, m) - cardPoints(b, m) || byStrength(a, b))[0];
    }
    // avoid tricks: lead the lowest card
    return legal.slice().sort((a, b) => byStrength(a, b) || cardPoints(a, m) - cardPoints(b, m))[0];
  }
  const wi = trickWinnerIndex(hs.trick, m);
  const cur = hs.trick[wi].card;
  const led = hs.trick[0].card.suit;
  const trickPts = hs.trick.reduce((s, p) => s + cardPoints(p.card, m), 0) + lastBonus;
  const winners = legal.filter((c) => beats(c, cur, led, m));
  const losers = legal.filter((c) => !beats(c, cur, led, m));
  const last = hs.trick.length === 3;
  if (need > 4 && winners.length) {
    const cheapest = winners.slice().sort(byStrength)[0];
    const gain = trickPts + cardPoints(cheapest, m);
    const safe = last || isBock(cheapest);
    // take it if it does not overshoot too much
    if (gain <= need + 10 && (safe || gain >= 10)) return cheapest;
  }
  if (losers.length) {
    // when we need points, keep strong cards; when we don't, dump high cards (and give points away)
    if (need > 4) return losers.sort((a, b) => cardPoints(a, m) - cardPoints(b, m) || byStrength(a, b))[0];
    return losers.sort((a, b) => byStrength(b, a) || cardPoints(b, m) - cardPoints(a, m))[0];
  }
  // forced to win: as cheaply as possible
  return legal.slice().sort((a, b) => cardPoints(a, m) - cardPoints(b, m) || byStrength(a, b))[0];
}

function level1Card(hs: HandState, seat: number, target: number, rng: () => number): Card {
  if (rng() < 0.5) return diffPolicy(hs, seat, target);
  const legal = legalCards(hs.hands[seat], hs.trick, effMode(hs));
  return legal[Math.floor(rng() * legal.length)];
}

function rollout(h: HandState, targets: number[]): void {
  while (!handOver(h)) applyPlay(h, diffPolicy(h, h.turn, targets[h.turn]));
}

function viewFor(g: DiffGame, seat: number): AiView {
  const hs = cloneHandState(g.hs!);
  const handSizes = hs.hands.map((h) => h.length);
  hs.hands = hs.hands.map((h, p) => (p === seat ? h.slice() : []));
  const known: Card[][] = [[], [], [], []];
  if (g.trumpCard && g.dealer !== seat && !hs.played[idx36(g.trumpCard)]) known[g.dealer].push(g.trumpCard);
  return { seat, hs, handSizes, known, chooser: -1, matchBonus: 0 };
}

/** Targets assumed for the other players: their prediction if public, else a typical value. */
function assumedTargets(g: DiffGame, seat: number): number[] {
  return [0, 1, 2, 3].map((p) => (p === seat || g.config.openPredictions ? g.predictions[p] ?? 39 : 39));
}

export function aiPredict(g: DiffGame, level: AiLevel, rng: () => number = Math.random, budgetMs = 600): number {
  const seat = predictor(g);
  const hand = g.dealtHands[seat];
  const m = g.mode;
  if (level === 1) {
    let s = 0;
    for (const c of hand) {
      if (isTrump(c, m)) s += c.rank === 11 ? 22 : c.rank === 9 ? 16 : 8;
      else if (c.rank === 14) s += 14;
      else if (c.rank === 13) s += 5;
    }
    return Math.round(Math.min(120, s) / 5) * 5;
  }
  const view = viewFor(g, seat);
  const candidates = level === 3 ? [0, 5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 95, 110] : [39];
  const err = new Array(candidates.length).fill(0);
  const pts: number[] = [];
  const t0 = performance.now();
  let n = 0;
  while (n < 120 && (n < 8 || performance.now() - t0 < (level === 3 ? budgetMs : budgetMs / 4))) {
    const hands = sampleHands(view, rng)!;
    candidates.forEach((T, i) => {
      const h = cloneHandState(g.hs!);
      h.hands = hands.map((x) => x.slice());
      const targets = assumedTargets(g, seat);
      targets[seat] = T;
      rollout(h, targets);
      const p = pointsOf(h)[seat];
      err[i] += Math.abs(p - T);
      if (level !== 3) pts.push(p);
    });
    n++;
  }
  if (level !== 3) {
    pts.sort((a, b) => a - b);
    return pts[Math.floor(pts.length / 2)]; // median of natural play
  }
  let best = 0;
  for (let i = 1; i < candidates.length; i++) if (err[i] < err[best]) best = i;
  // refine around the best candidate
  return candidates[best];
}

export function aiDiffCard(g: DiffGame, level: AiLevel, rng: () => number = Math.random, budgetMs = 350): Card {
  const seat = g.hs!.turn;
  const target = g.predictions[seat] ?? 39;
  const view = viewFor(g, seat);
  if (level === 1) return level1Card(view.hs, seat, target, rng);
  if (level === 2) return diffPolicy(view.hs, seat, target);
  const legal = legalCards(view.hs.hands[seat], view.hs.trick, effMode(view.hs));
  if (legal.length === 1) return legal[0];
  const err = new Array(legal.length).fill(0);
  const targets = assumedTargets(g, seat);
  const t0 = performance.now();
  let n = 0;
  while (n < 250 && (n < 16 || performance.now() - t0 < budgetMs)) {
    const hands = sampleHands(view, rng)!;
    legal.forEach((c, i) => {
      const h = cloneHandState(view.hs);
      h.hands = hands.map((x) => x.slice());
      applyPlay(h, c);
      rollout(h, targets);
      err[i] += Math.abs(pointsOf(h)[seat] - target);
    });
    n++;
  }
  let best = 0;
  for (let i = 1; i < legal.length; i++) if (err[i] < err[best]) best = i;
  return legal[best];
}

export { newHandState, sameCard, shuffle };
