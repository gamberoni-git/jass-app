/**
 * Tschau Sepp computer players.
 * L1: random legal card, sometimes forgets Tschau/Sepp. L2: heuristic (dump points, keep the Under as joker,
 * attack a player who is about to finish, keep suits flexible). L3: Monte-Carlo over the legal cards with sampled
 * hidden hands (consistent with hand sizes, known swapped cards and observed voids) and L2 rollouts.
 */
import type { Card, Suit } from '../../core/cards';
import { fullDeck, sameCard, shuffle, SUITS } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { TSGame } from './state';
import { bestSuit, handPoints, inRound, isUnder, tsCardPoints, tsDraw, tsLegal, tsPass, tsPlay, tsSwap, tsWish } from './state';

const budget = { ms: 300, samples: 200 };
const WIN_BONUS = 10;
export function setTSBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

export type TSAction =
  | { kind: 'play'; card: Card; said: boolean }
  | { kind: 'draw' }
  | { kind: 'pass' }
  | { kind: 'wish'; suit: Suit }
  | { kind: 'swap'; target: number | null; give: Card | null };

function neighbour(g: TSGame, seat: number, dir: number): number {
  const P = g.config.players;
  let s = seat;
  do { s = (s + dir + P) % P; } while (g.out.includes(s) && s !== seat);
  return s;
}

function scoreCard(g: TSGame, seat: number, c: Card): number {
  const hand = g.hands[seat];
  const rest = hand.filter((x) => !sameCard(x, c));
  const next = neighbour(g, seat, g.dir);
  const prev = neighbour(g, seat, -g.dir);
  const nextN = g.hands[next].length;
  let v = tsCardPoints(c) * 0.3;
  v += 2 * rest.filter((x) => x.suit === c.suit && !isUnder(x)).length;
  v += 1.2 * rest.filter((x) => x.rank === c.rank).length;
  if (isUnder(c)) v -= rest.length <= 1 ? -5 : 12;
  if (c.rank === 7) v += nextN <= 2 ? 9 : 2;
  if (c.rank === 8) v += nextN <= 2 ? 7 : 1;
  if (c.rank === 14) v += g.voids[next]?.includes(c.suit) ? 6 : nextN <= 2 ? 3 : 1;
  if (c.rank === 10) v += g.hands[prev].length > nextN ? 3 : g.hands[prev].length < nextN ? -2 : 0;
  if (c.rank === 6) v += 1;
  return v;
}

function swapChoice(g: TSGame, seat: number): { target: number | null; give: Card | null } {
  const hand = g.hands[seat];
  const cands = hand.filter((c) => !isUnder(c) && c.rank !== 7 && c.rank !== 8);
  if (!cands.length) return { target: null, give: null };
  const give = cands.slice().sort((a, b) => tsCardPoints(b) - tsCardPoints(a))[0];
  if (tsCardPoints(give) < 9) return { target: null, give: null };
  const others = inRound(g).filter((s) => s !== seat && g.hands[s].length > 0);
  if (!others.length) return { target: null, give: null };
  const target = others.sort((a, b) => g.hands[b].length - g.hands[a].length)[0];
  return { target, give };
}

/** L2 policy (also used in rollouts). */
export function tsPolicy(g: TSGame, rng: () => number, forget = 0): TSAction {
  const seat = g.turn;
  if (g.phase === 'wish') return { kind: 'wish', suit: bestSuit(g.hands[seat]) };
  if (g.phase === 'swap') return { kind: 'swap', ...swapChoice(g, seat) };
  const legal = tsLegal(g);
  const said = !(forget > 0 && g.hands[seat].length <= 2 && rng() < forget);
  if (g.drawn) return legal.length ? { kind: 'play', card: legal[0], said } : { kind: 'pass' };
  if (!legal.length) return { kind: 'draw' };
  let best = legal[0];
  let bv = -Infinity;
  for (const c of legal) { const v = scoreCard(g, seat, c); if (v > bv) { bv = v; best = c; } }
  return { kind: 'play', card: best, said };
}

export function applyAction(g: TSGame, a: TSAction, rng: () => number): TSGame {
  switch (a.kind) {
    case 'play': return tsPlay(g, a.card, a.said, rng);
    case 'draw': return tsDraw(g, rng);
    case 'pass': return tsPass(g);
    case 'wish': return tsWish(g, a.suit);
    case 'swap': return tsSwap(g, a.target, a.give, rng);
  }
}

const k = (c: Card) => `${c.suit}${c.rank}`;

/** Sample a full deal consistent with what `me` knows. */
function sample(g: TSGame, me: number, rng: () => number): TSGame | null {
  const seen = new Set<string>([...g.hands[me].map(k), ...g.discard.map(k)]);
  const unknown = shuffle(fullDeck().filter((c) => !seen.has(k(c))), rng);
  const P = g.config.players;
  for (let attempt = 0; attempt < 20; attempt++) {
    const pool = attempt ? shuffle(unknown, rng) : unknown.slice();
    const hands: Card[][] = Array.from({ length: P }, (_, s) => (s === me ? g.hands[me].slice() : []));
    // known cards first
    const rest: Card[] = [];
    for (const c of pool) {
      const owner = g.known[k(c)];
      if (owner !== undefined && owner !== me && hands[owner].length < g.hands[owner].length) hands[owner].push(c);
      else rest.push(c);
    }
    const strict = attempt < 15;
    const left: Card[] = [];
    for (const c of rest) {
      let placed = false;
      for (let s = 0; s < P && !placed; s++) {
        if (s === me || hands[s].length >= g.hands[s].length) continue;
        if (strict && g.voids[s]?.includes(c.suit) && !isUnder(c)) continue;
        if (strict && g.voids[s]?.length && isUnder(c)) continue;
        // spread randomly: only take with a probability proportional to the remaining need
        if (rng() < 0.5) continue;
        hands[s].push(c);
        placed = true;
      }
      if (!placed) left.push(c);
    }
    // fill remaining needs ignoring randomness
    const stock: Card[] = [];
    for (const c of left) {
      let placed = false;
      for (let s = 0; s < P && !placed; s++) {
        if (s === me || hands[s].length >= g.hands[s].length) continue;
        if (strict && ((g.voids[s]?.includes(c.suit) && !isUnder(c)) || (g.voids[s]?.length && isUnder(c)))) continue;
        hands[s].push(c);
        placed = true;
      }
      if (!placed) stock.push(c);
    }
    if (hands.every((h, s) => h.length === g.hands[s].length) && stock.length === g.stock.length) {
      return { ...g, hands, stock: shuffle(stock, rng), events: [] };
    }
  }
  return null;
}

function rolloutValue(g0: TSGame, me: number, rng: () => number): number {
  let g = g0;
  const startHand = g0.handNo;
  for (let i = 0; i < 250 && g.phase !== 'handEnd' && g.phase !== 'gameOver' && g.handNo === startHand; i++) {
    if (g.out.includes(me) && g.config.mode === 'kids') return 60 - 15 * g.out.indexOf(me);
    g = applyAction(g, tsPolicy(g, rng), rng);
  }
  if (g.config.mode === 'kids') {
    if (g.out.includes(me)) return 60 - 15 * g.out.indexOf(me);
    const others = inRound(g).filter((s) => s !== me);
    return others.reduce((a, s) => a + g.hands[s].length, 0) / Math.max(1, others.length) * 3 - g.hands[me].length * 3;
  }
  const pts = g.hands.map((h, s) => (g.out.includes(s) ? 0 : handPoints(h)));
  const others = pts.filter((_, s) => s !== me);
  return others.reduce((a, b) => a + b, 0) / others.length - pts[me] + (g.out.includes(me) ? WIN_BONUS : 0);
}

export function aiTSAction(g: TSGame, level: AiLevel, rng: () => number = Math.random): TSAction {
  if (level === 1) {
    const seat = g.turn;
    if (g.phase === 'wish') return { kind: 'wish', suit: rng() < 0.5 ? bestSuit(g.hands[seat]) : SUITS[Math.floor(rng() * 4)] };
    if (g.phase === 'swap') return rng() < 0.5 ? { kind: 'swap', target: null, give: null } : { kind: 'swap', ...swapChoice(g, seat) };
    const legal = tsLegal(g);
    const said = !(g.hands[seat].length <= 2 && rng() < 0.2);
    if (g.drawn) return legal.length ? { kind: 'play', card: legal[0], said } : { kind: 'pass' };
    if (!legal.length) return { kind: 'draw' };
    return { kind: 'play', card: legal[Math.floor(rng() * legal.length)], said };
  }
  if (level === 2) return tsPolicy(g, rng);
  // Level 3
  const me = g.turn;
  let cands: TSAction[];
  if (g.phase === 'wish') cands = SUITS.map((suit) => ({ kind: 'wish', suit }) as TSAction);
  else if (g.phase === 'swap') return tsPolicy(g, rng);
  else {
    const legal = tsLegal(g);
    if (g.drawn) cands = legal.length ? [{ kind: 'play', card: legal[0], said: true }, { kind: 'pass' }] : [{ kind: 'pass' }];
    else if (!legal.length) return { kind: 'draw' };
    else cands = legal.map((card) => ({ kind: 'play', card, said: true }) as TSAction);
  }
  if (cands.length === 1) return cands[0];
  const scores = new Array(cands.length).fill(0);
  const t0 = performance.now();
  let n = 0;
  while (n < budget.samples && (n < 12 || performance.now() - t0 < budget.ms)) {
    const s = sample(g, me, rng);
    if (!s) break;
    cands.forEach((a, i) => { scores[i] += rolloutValue(applyAction(s, a, rng), me, rng); });
    n++;
  }
  if (n === 0) return tsPolicy(g, rng);
  let best = 0;
  for (let i = 1; i < cands.length; i++) if (scores[i] > scores[best]) best = i;
  return cands[best];
}
