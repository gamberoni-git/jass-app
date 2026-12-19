/**
 * Pandur computer players.
 * L1: rough number bids from trump strength, no specials, greedy play.
 * L2: bids and trump from quick simulations (hidden hands sampled), heuristic play, dedicated Misère/Pandur policies.
 * L3: more simulations, Monte-Carlo card play that optimises the contract outcome.
 * Hidden cards are never read: simulations only sample them.
 */
import type { Card } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { beats, bestWeis, compareWeis, findWeis, hasStoeck, idx36, isTrump, rankStrength } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { applyPlay, effMode, handOver, newHandState } from '../schieber/state';
import { heuristicCard, level1Card, makeView, monteCarloCard, trumpScore as trumpScoreSafe } from '../schieber/ai';
import { fullDeck, shuffle } from '../../core/cards';
import type { PBid, PandurGame, SpecialKind } from './state';
import {
  PANDUR_DECK, contractMade, currentWinner, isMisere, isPandur, legalSpecials, localOf, minNumBid, pandurLegal, trumpOptions, writePoints,
} from './state';

const budget = { cardMs: 350, cardSamples: 300, bidSamples: 80, bidMs: 600 };
export function setPandurBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

// ------------------------------------------------------------ policies (local indices, declarer = team 0)

function strengthSort(m: ReturnType<typeof effMode>) {
  return (a: Card, b: Card) => rankStrength(a, m) + (isTrump(a, m) ? 50 : 0) - rankStrength(b, m) - (isTrump(b, m) ? 50 : 0);
}

/** Misère: the Übernehmer avoids tricks. */
function misereDeclarer(h: HandState, bid: PBid): Card {
  const m = effMode(h);
  const legal = pandurLegal(h, bid);
  if (legal.length === 1) return legal[0];
  const bySt = strengthSort(m);
  if (h.trick.length === 0) return legal.slice().sort(bySt)[0];
  const wi = h.trick.reduce((bi, p, i) => (beats(p.card, h.trick[bi].card, h.trick[0].card.suit, m) ? i : bi), 0);
  const cur = h.trick[wi].card;
  const led = h.trick[0].card.suit;
  const losers = legal.filter((c) => !beats(c, cur, led, m));
  if (losers.length) return losers.sort((a, b) => bySt(b, a))[0]; // get rid of the highest card that still loses
  return h.trick.length === h.n - 1 ? legal.slice().sort((a, b) => bySt(b, a))[0] : legal.slice().sort(bySt)[0];
}

/** Misère: the opponents try to force the Übernehmer to take a trick. */
function misereOpponent(h: HandState, bid: PBid): Card {
  const m = effMode(h);
  const legal = pandurLegal(h, bid);
  if (legal.length === 1) return legal[0];
  const bySt = strengthSort(m);
  const decl = h.teams.indexOf(0);
  if (h.trick.length === 0) {
    const ok = legal.filter((c) => !h.voids[decl][['S', 'H', 'R', 'E'].indexOf(c.suit)]);
    return (ok.length ? ok : legal).slice().sort(bySt)[0];
  }
  const led = h.trick[0].card.suit;
  const declPlayed = h.trick.some((p) => p.player === decl);
  const w = currentWinner(h);
  if (declPlayed && w === decl) {
    const cur = h.trick.find((p) => p.player === w)!.card;
    const under = legal.filter((c) => !beats(c, cur, led, m));
    if (under.length) return under.sort((a, b) => bySt(b, a))[0];
    return legal.slice().sort(bySt)[0];
  }
  if (declPlayed) return legal.slice().sort((a, b) => bySt(b, a))[0]; // trick is lost for the purpose: dump a high card
  return legal.slice().sort(bySt)[0]; // keep the trick low so that the Übernehmer has to win it
}

function pandurPolicy(h: HandState, bid: PBid): Card {
  if (isMisere(bid)) return h.teams[h.turn] === 0 ? misereDeclarer(h, bid) : misereOpponent(h, bid);
  if (bid.kind === 'misereMit' || bid.kind === 'pandurMit') {
    const legal = pandurLegal(h, bid);
    if (legal.length === 1) return legal[0];
    if (h.tricks.length === 0 && h.trick.length === 0) return legal.slice().sort(strengthSort(effMode(h))).reverse()[0];
  }
  return heuristicCard(h, h.turn, h.teams.indexOf(0));
}

function playOut(h: HandState, bid: PBid): void {
  while (!handOver(h)) {
    applyPlay(h, pandurPolicy(h, bid));
    if (h.trick.length === 0 && (isMisere(bid) || isPandur(bid))) {
      // contract decided?
      if (isMisere(bid) && h.tricks.some((t) => h.teams[t.winner] === 0)) return;
      if (isPandur(bid) && h.tricks.some((t) => h.teams[t.winner] !== 0)) return;
    }
  }
}

// ------------------------------------------------------------ evaluation of a hand for the Übernehmer

interface Sample { hands: Card[][] } // local indices

function sampleFor(g: PandurGame, seat: number, rng: () => number): Sample {
  const own = g.hands[seat];
  const mine = new Set(own.map(idx36));
  const rest = shuffle(PANDUR_DECK.filter((c) => !mine.has(idx36(c))), rng);
  const me = localOf(g, seat);
  let k = 0;
  const hands = g.active.map((_, i) => (i === me ? own.slice() : rest.slice(k * 8, (k++ + 1) * 8)));
  return { hands };
}

function weisAndStoeck(hands: Card[][], dl: number, mode: Mode): number {
  const decl = hands.map((h) => findWeis(h));
  let best = null;
  let bp = -1;
  for (let k = 0; k < 3; k++) {
    const b = bestWeis(decl[k], mode);
    if (b && (!best || compareWeis(b, best, mode) > 0)) { best = b; bp = k; }
  }
  let s = bp === dl ? decl[dl].reduce((a, w) => a + w.points, 0) : 0;
  if (hasStoeck(hands[dl], mode)) s += 20;
  return s;
}

function simulate(hands: Card[][], dl: number, bid: PBid, mode: Mode): { pts: number; made: boolean } {
  const teams = hands.map((_, i) => (i === dl ? 0 : 1));
  const h = newHandState(mode, hands, dl, teams);
  for (const c of OUT) h.played[idx36(c)] = true;
  playOut(h, bid);
  const ws = bid.kind === 'num' ? weisAndStoeck(hands, dl, mode) : 0;
  return { pts: h.points[0] + ws, made: contractMade(h, bid, ws, 0) };
}

const NUM: PBid = { kind: 'num', n: 0 };
const OUT = fullDeck().filter((c) => c.rank < 9);

/** Monte-Carlo profile of the seat's hand: number-bid point distribution per mode and success rates of the specials. */
function profile(g: PandurGame, seat: number, level: AiLevel, rng: () => number) {
  const dl = localOf(g, seat);
  const hand = g.hands[seat];
  const modes: Mode[] = (['E', 'R', 'H', 'S'] as const).map((s) => ({ kind: 'trump', suit: s }) as Mode);
  if (g.config.obenUnden) modes.push({ kind: 'obenabe' }, { kind: 'undenufe' });
  const pts = modes.map(() => [] as number[]);
  const spec: Record<SpecialKind, number> = { misereOhne: 0, misereMit: 0, pandurOhne: 0, pandurMit: 0 };
  // suits for the "mit" contracts: Pandur mit = strongest suit, Misère mit = suit with the lowest cards
  const held = (['E', 'R', 'H', 'S'] as const).filter((s) => hand.some((c) => c.suit === s));
  const tscore = (s: string) => trumpScoreSafe(hand, { kind: 'trump', suit: s as 'E' });
  const pmSuit = held.slice().sort((a, b) => tscore(b) - tscore(a))[0];
  const avgRank = (s: string) => { const cs = hand.filter((c) => c.suit === s); return cs.reduce((x, c) => x + c.rank, 0) / cs.length - cs.length * 0.6; };
  const mmSuit = held.slice().sort((a, b) => avgRank(a) - avgRank(b))[0];
  const N = level === 3 ? budget.bidSamples : Math.max(16, budget.bidSamples / 4);
  const t0 = performance.now();
  let n = 0;
  while (n < N && (n < 10 || performance.now() - t0 < (level === 3 ? budget.bidMs : budget.bidMs / 3))) {
    const { hands } = sampleFor(g, seat, rng);
    modes.forEach((m, i) => pts[i].push(simulate(hands.map((x) => x.slice()), dl, NUM, m).pts));
    if (simulate(hands.map((x) => x.slice()), dl, { kind: 'misereOhne' }, { kind: 'obenabe' }).made) spec.misereOhne++;
    if (simulate(hands.map((x) => x.slice()), dl, { kind: 'pandurOhne' }, { kind: 'obenabe' }).made) spec.pandurOhne++;
    if (simulate(hands.map((x) => x.slice()), dl, { kind: 'misereMit' }, { kind: 'trump', suit: mmSuit }).made) spec.misereMit++;
    if (simulate(hands.map((x) => x.slice()), dl, { kind: 'pandurMit' }, { kind: 'trump', suit: pmSuit }).made) spec.pandurMit++;
    n++;
  }
  for (const k of Object.keys(spec) as SpecialKind[]) spec[k] /= n;
  return { modes, pts, spec, pmSuit, mmSuit };
}

const pAtLeast = (xs: number[], a: number) => xs.filter((x) => x >= a).length / xs.length;

export function aiPandurBid(g: PandurGame, level: AiLevel, rng: () => number = Math.random): PBid | null {
  const seat = g.bidTurn;
  const minN = minNumBid(g);
  if (level === 1) {
    const hand = g.hands[seat];
    const best = Math.max(...(['E', 'R', 'H', 'S'] as const).map((s) => trumpScoreSafe(hand, { kind: 'trump', suit: s })));
    const est = 45 + best * 1.3 + (rng() - 0.5) * 30;
    return est >= minN ? { kind: 'num', n: minN } : null;
  }
  const pr = profile(g, seat, level, rng);
  const thr = level === 3 ? 0.55 : 0.5;
  let bestBid: PBid | null = null;
  let bestEv = 0;
  const consider = (b: PBid, p: number) => {
    if (p < thr) return;
    const ev = writePoints(b) * (2 * p - 1) + (b.kind === 'num' ? 0 : -0.05);
    if (ev > bestEv) { bestEv = ev; bestBid = b; }
  };
  // number bids: the lowest legal amount of every Schreibpunkte bracket
  for (const n of [minN, ...[150, 200, 210, 250, 260, 300, 310].filter((x) => x > minN)]) {
    let p = 0;
    for (const xs of pr.pts) p = Math.max(p, pAtLeast(xs, n));
    consider({ kind: 'num', n }, p);
  }
  for (const s of legalSpecials(g)) consider({ kind: s }, pr.spec[s]);
  return bestBid;
}

/** Trump for the Übernehmer (number bids and "mit" contracts). */
export function aiPandurTrump(g: PandurGame, level: AiLevel, rng: () => number = Math.random): Mode {
  const opts = trumpOptions(g);
  const seat = g.declarer!;
  const hand = g.hands[seat];
  const bid = g.high!;
  if (level === 1 || bid.kind !== 'num') {
    if (bid.kind === 'misereMit') {
      const avg = (m: Mode) => { const cs = hand.filter((c) => m.kind === 'trump' && c.suit === m.suit); return cs.reduce((x, c) => x + c.rank, 0) / cs.length - cs.length * 0.6; };
      return opts.slice().sort((a, b) => avg(a) - avg(b))[0];
    }
    return opts.slice().sort((a, b) => trumpScoreSafe(hand, b) - trumpScoreSafe(hand, a))[0];
  }
  const dl = localOf(g, seat);
  const ok = opts.map(() => 0);
  const N = level === 3 ? budget.bidSamples : 20;
  for (let n = 0; n < N; n++) {
    const { hands } = sampleFor(g, seat, rng);
    opts.forEach((m, i) => { if (simulate(hands.map((x) => x.slice()), dl, bid, m).made) ok[i]++; });
  }
  let bi = 0;
  for (let i = 1; i < opts.length; i++) if (ok[i] > ok[bi] || (ok[i] === ok[bi] && trumpScoreSafe(hand, opts[i]) > trumpScoreSafe(hand, opts[bi]))) bi = i;
  return opts[bi];
}

export function aiPandurCard(g: PandurGame, level: AiLevel, rng: () => number = Math.random): Card {
  const hs = g.hs!;
  const bid = g.high!;
  const view = makeView({ hs, chooser: hs.teams.indexOf(0), weisResolved: g.weisResolved, weisWinnerTeam: g.weisWinnerTeam, weisDecl: g.weisDecl, config: { matchBonus: 0 } }, hs.turn);
  const legal = pandurLegal(view.hs, bid);
  if (legal.length === 1) return legal[0];
  if (level === 1) {
    if (isMisere(bid)) return pandurPolicy(view.hs, bid);
    const c = level1Card(view.hs, hs.turn, rng);
    return legal.some((l) => l.suit === c.suit && l.rank === c.rank) ? c : legal[0];
  }
  if (level === 2) return pandurPolicy(view.hs, bid);
  const evalFn = (sim: HandState, team: number) => {
    const made = contractMade(sim, bid, g.weisCounts, g.stoeck);
    const v = (made ? 100 : -100) + (bid.kind === 'num' ? (sim.points[0] - (bid.n - g.weisCounts - g.stoeck)) * 0.2 : 0);
    return team === 0 ? v : -v;
  };
  return monteCarloCard(view, rng, budget.cardMs, budget.cardSamples, evalFn, (h) => pandurPolicy(h, bid), (h) => pandurLegal(h, bid));
}

