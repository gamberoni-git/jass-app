/**
 * Sidi Barani computer players.
 * L1: bids from a rough hand score (noisy, optimistic), never doubles, plays greedily.
 * L2: bids from a calibrated hand-strength estimate incl. partner's bid, doubles/konters by heuristics,
 *     heuristic card play with card memory.
 * L3: Monte-Carlo: hidden hands sampled consistent with everybody's bids (a bidder's hand must fit his bid),
 *     voids and weis; card play optimises points incl. the contract bonus.
 */
import type { Card } from '../../core/cards';
import { fullDeck, shuffle } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { idx36, teamOf } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { newHandState } from '../schieber/state';
import { heuristicCard, level1Card, makeView, monteCarloCard, rollout, trumpScore } from '../schieber/ai';
import { expectedFromScore } from '../coiffeur/ai';
import type { Bid, BidAction, SidiGame } from './state';
import { bidAmounts, canDouble, maxBid, minNextBid, sidiCardPoints, sidiModes } from './state';

const budget = { cardMs: 350, cardSamples: 300, bidMs: 600 };
export function setSidiBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

const key = (m: Mode) => JSON.stringify(m);

/** Highest bid each player made (with mode). */
function lastBids(g: SidiGame): (Bid | null)[] {
  const res: (Bid | null)[] = [null, null, null, null];
  for (const e of g.bidLog) if (e.action.type === 'bid') res[e.player] = e.action.bid;
  return res;
}

/** L2 estimate of the team's card points if `seat`'s team plays `mode` with `seat` leading. */
function teamEstimate(g: SidiGame, seat: number, mode: Mode): number {
  let e = expectedFromScore(g.hands[seat], mode);
  const pb = lastBids(g)[(seat + 2) % 4];
  if (pb && key(pb.mode) === key(mode)) e = Math.max(e, pb.amount + 8 + 0.5 * (e - 82));
  return e;
}

function roundDown(g: SidiGame, x: number): number {
  const step = g.config.bidStep;
  return Math.floor(x / step) * step;
}

/** Sample the other three hands so that every player who bid holds a hand fitting his bid. */
function sampleConsistent(g: SidiGame, seat: number, rng: () => number, extra?: (hands: Card[][]) => boolean): Card[][] {
  const mine = new Set(g.hands[seat].map(idx36));
  const rest = fullDeck().filter((c) => !mine.has(idx36(c)));
  const bids = lastBids(g);
  let fallback: Card[][] | null = null;
  for (let t = 0; t < 80; t++) {
    const sh = shuffle(rest, rng);
    let k = 0;
    const hands = [0, 1, 2, 3].map((p) => (p === seat ? g.hands[seat].slice() : sh.slice(k * 9, (k++ + 1) * 9)));
    fallback = hands;
    let ok = true;
    for (let p = 0; p < 4 && ok; p++) {
      const b = bids[p];
      if (p === seat || !b) continue;
      if (expectedFromScore(hands[p], b.mode) < b.amount - 25) ok = false;
    }
    if (ok && extra && !extra(hands)) ok = false;
    if (ok) return hands;
  }
  return fallback!;
}

/** Monte-Carlo distribution of the declarer team's card points for `mode`, declarer `decl`, seen from `seat`. */
function mcPoints(g: SidiGame, seat: number, decl: number, mode: Mode, rng: () => number, ms: number, extra?: (h: Card[][]) => boolean): number[] {
  const res: number[] = [];
  const t0 = performance.now();
  while (res.length < 200 && (res.length < 12 || performance.now() - t0 < ms)) {
    const hands = sampleConsistent(g, seat, rng, extra);
    const h = newHandState(mode, hands, decl);
    rollout(h, decl);
    res.push(sidiCardPoints(h, g.config.matchTotal).pts[teamOf(decl)]);
  }
  return res;
}

const pAtLeast = (xs: number[], a: number) => xs.filter((x) => x >= a).length / xs.length;

export function aiSidiBid(g: SidiGame, level: AiLevel, rng: () => number = Math.random): BidAction {
  const seat = g.bidTurn;
  const modes = sidiModes(g.config);
  const amounts = bidAmounts(g);
  const partnerHolds = g.declarer !== null && teamOf(g.declarer) === teamOf(seat);

  // ---- double?
  if (canDouble(g) && level >= 2 && g.high) {
    const mode = g.high.mode;
    let pMake: number;
    if (level === 3) pMake = pAtLeast(mcPoints(g, seat, g.declarer!, mode, rng, budget.bidMs / 2), g.high.amount);
    else pMake = expectedFromScore(g.hands[seat], mode) > 100 ? 0.2 : 0.6;
    // only double when overbidding is not clearly better
    if (pMake < 0.28) return { type: 'double' };
  }
  if (!amounts.length) return { type: 'pass' };

  // ---- own best contract
  let best: Bid | null = null;
  if (level === 1) {
    let bm = modes[0];
    let bs = -Infinity;
    for (const m of modes) { const s = trumpScore(g.hands[seat], m); if (s > bs) { bs = s; bm = m; } }
    const est = 58 + bs * 0.8 + (rng() - 0.5) * 30;
    best = { amount: roundDown(g, est), mode: bm };
  } else if (level === 2) {
    for (const m of modes) {
      const a = roundDown(g, teamEstimate(g, seat, m) - 8);
      if (!best || a > best.amount) best = { amount: a, mode: m };
    }
  } else {
    // pick the two most promising modes by heuristic, then evaluate by simulation
    const cands = modes.map((m) => ({ m, e: teamEstimate(g, seat, m) })).sort((a, b) => b.e - a.e).slice(0, 2);
    for (const c of cands) {
      const pts = mcPoints(g, seat, seat, c.m, rng, budget.bidMs / 2);
      // highest amount we make with >= 60%; scaled by the bonus value
      let a = 0;
      for (let x = g.config.minBid; x <= maxBid(g.config); x += g.config.bidStep) if (pAtLeast(pts, x) >= 0.6) a = x;
      if (pAtLeast(pts, maxBid(g.config)) >= 0.6) a = maxBid(g.config);
      if (!best || a > best.amount) best = { amount: a, mode: c.m };
    }
  }
  if (!best || best.amount < minNextBid(g)) return { type: 'pass' };
  // don't take the bid away from partner for a few points in another mode
  if (partnerHolds && g.high && key(best.mode) !== key(g.high.mode) && best.amount < g.high.amount + 15) return { type: 'pass' };
  const amount = Math.min(best.amount, maxBid(g.config));
  return { type: 'bid', bid: { amount: amounts.includes(amount) ? amount : amounts[0], mode: best.mode } };
}

export function aiSidiKontern(g: SidiGame, level: AiLevel, rng: () => number = Math.random): boolean {
  if (level === 1) return false;
  const seat = g.declarer!;
  const mode = g.high!.mode;
  if (level === 2) return teamEstimate(g, seat, mode) >= g.high!.amount + 20;
  const doubler = g.doubler!;
  const pts = mcPoints(g, seat, seat, mode, rng, budget.bidMs / 2, (h) => expectedFromScore(h[doubler], mode) > 90);
  return pAtLeast(pts, g.high!.amount) > 0.7;
}

export function aiSidiCard(g: SidiGame, level: AiLevel, rng: () => number = Math.random): Card {
  const seat = g.hs!.turn;
  const view = makeView({ hs: g.hs, chooser: g.declarer, weisResolved: g.weisResolved, weisWinnerTeam: g.weisWinnerTeam, weisDecl: g.weisDecl, config: { matchBonus: 100 } }, seat);
  if (level === 1) return level1Card(view.hs, seat, rng);
  if (level === 2) return heuristicCard(view.hs, seat, g.declarer!);
  const dt = teamOf(g.declarer!);
  const bid = g.high!.amount;
  const bonus = bid * g.factor;
  const evalFn = (sim: HandState, team: number) => {
    const { pts } = sidiCardPoints(sim, g.config.matchTotal);
    const b: [number, number] = [0, 0];
    b[pts[dt] >= bid ? dt : 1 - dt] = bonus;
    return pts[team] + b[team] - pts[1 - team] - b[1 - team];
  };
  return monteCarloCard(view, rng, budget.cardMs, budget.cardSamples, evalFn);
}
