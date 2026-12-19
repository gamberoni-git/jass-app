/**
 * Hose abe computer players.
 * L1: greedy-ish with random swaps. L2: take the best swap, knock with a strong hand (or when nothing improves).
 * L3: Monte-Carlo over all moves with sampled hidden hands (respecting cards known from the middle) and L2 rollouts.
 */
import type { Card } from '../../core/cards';
import { fullDeck, shuffle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { HoseGame } from './state';
import { canKnock, handValue, hoseDealer, hoseKnock, hoseSwap, hoseSwapAll } from './state';

const KNOCK_LOW = 22;
const budget = { ms: 300, samples: 200 };
export function setHoseBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

export type HoseAction =
  | { kind: 'dealer'; keep: boolean }
  | { kind: 'swap'; hand: Card; mid: Card }
  | { kind: 'swapAll' }
  | { kind: 'knock' };

export function applyHose(g: HoseGame, a: HoseAction): HoseGame {
  switch (a.kind) {
    case 'dealer': return hoseDealer(g, a.keep);
    case 'swap': return hoseSwap(g, a.hand, a.mid);
    case 'swapAll': return hoseSwapAll(g);
    case 'knock': return hoseKnock(g);
  }
}

function moves(g: HoseGame): { a: HoseAction; v: number }[] {
  const h = g.hands[g.turn];
  const res: { a: HoseAction; v: number }[] = [];
  for (const hc of h) for (const mc of g.middle) res.push({ a: { kind: 'swap', hand: hc, mid: mc }, v: handValue(h.map((c) => (c === hc ? mc : c))) });
  res.push({ a: { kind: 'swapAll' }, v: handValue(g.middle) });
  return res;
}

export function hosePolicy(g: HoseGame, knockAt = 26): HoseAction {
  if (g.phase === 'dealer') return { kind: 'dealer', keep: handValue(g.hands[g.dealer]) >= 21 };
  const cur = handValue(g.hands[g.turn]);
  const ms = moves(g);
  const best = ms.reduce((a, b) => (b.v > a.v ? b : a));
  if (best.v >= 31) return best.a;
  if (canKnock(g) && cur >= knockAt) return { kind: 'knock' };
  if (best.v <= cur && canKnock(g) && cur >= KNOCK_LOW) return { kind: 'knock' };
  return best.a;
}

const key = (c: Card) => `${c.suit}${c.rank}`;

function sample(g: HoseGame, me: number, rng: () => number): HoseGame {
  const seen = new Set<string>([...g.hands[me].map(key), ...g.middle.map(key)]);
  let pool = shuffle(fullDeck().filter((c) => !seen.has(key(c))), rng);
  const hands: Card[][] = g.hands.map((h, s) => (s === me ? h.slice() : []));
  const knownOf = (s: number) => pool.filter((c) => g.known[key(c)] === s);
  for (let s = 0; s < hands.length; s++) {
    if (s === me || g.hands[s].length === 0) continue;
    const fixed = knownOf(s).slice(0, g.hands[s].length);
    const need = g.hands[s].length - fixed.length;
    const free = pool.filter((c) => g.known[key(c)] === undefined);
    // opponents improved their hands on every turn: best of (1 + turns) random fills, 
    const tries = 1 + Math.min(4, g.taken[s] ?? 0);
    let best: Card[] | null = null;
    let bv = -1;
    for (let t = 0; t < tries; t++) {
      const fill = shuffle(free, rng).slice(0, need);
      const h = [...fixed, ...fill];
      const v = handValue(h);
      if (v > bv) { bv = v; best = h; }
    }
    if (!best) best = [...fixed, ...shuffle(free, rng).slice(0, need)];
    hands[s] = best;
    const used = new Set(best.map(key));
    pool = pool.filter((c) => !used.has(key(c)));
  }
  return { ...g, hands, stock: pool, events: [] };
}

function rollout(g0: HoseGame, me: number, base: number, lives0: number): number {
  let g = g0;
  for (let i = 0; i < 200 && (g.phase === 'play' || g.phase === 'dealer'); i++) g = applyHose(g, hosePolicy(g));
  const r = g.results[g.results.length - 1];
  if (!r || g.results.length === base) return 0;
  return -(r.pay[me] ?? 0) - (r.eliminated.includes(me) ? 3 : 0) + (lives0 === 0 && r.pay[me] ? -2 : 0);
}

export function aiHoseAction(g: HoseGame, level: AiLevel, rng: () => number = Math.random): HoseAction {
  const me = g.phase === 'dealer' ? g.dealer : g.turn;
  if (level === 1) {
    if (g.phase === 'dealer') return { kind: 'dealer', keep: rng() < 0.6 };
    if (rng() < 0.3) { const ms = moves(g); return ms[Math.floor(rng() * ms.length)].a; }
    return hosePolicy(g, 24);
  }
  if (level === 2) return hosePolicy(g);
  let cands: HoseAction[];
  if (g.phase === 'dealer') cands = [{ kind: 'dealer', keep: true }, { kind: 'dealer', keep: false }];
  else {
    cands = moves(g).map((m) => m.a);
    if (canKnock(g)) cands.push({ kind: 'knock' });
  }
  const sc = new Array(cands.length).fill(0);
  const t0 = performance.now();
  let n = 0;
  while (n < budget.samples && (n < 12 || performance.now() - t0 < budget.ms)) {
    const s = sample(g, me, rng);
    cands.forEach((a, i) => { sc[i] += rollout(applyHose(s, a), me, g.results.length, g.lives[me]); });
    n++;
  }
  let b = 0;
  for (let i = 1; i < cands.length; i++) if (sc[i] > sc[b] + 1e-9) b = i;
  return cands[b];
}
