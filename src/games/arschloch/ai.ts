/**
 * Arschlöchle computer players.
 * L1: random legal play (rarely passes). L2: heuristic (lead low groups, follow cheaply without breaking groups,
 * keep top cards for the end). L3: Monte-Carlo over the options with sampled hidden hands and L2 rollouts.
 */
import type { Card } from '../../core/cards';
import { fullDeck, shuffle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { ArGame } from './state';
import { arGive, arOptions, arPass, arPlay, canPass, lastPlay, sortAr, valueOf, valueOrder } from './state';

const budget = { ms: 300, samples: 150 };
export function setArBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

export type ArAction = { kind: 'play'; cards: Card[] } | { kind: 'pass' } | { kind: 'give'; cards: Card[] };

function groups(g: ArGame, hand: Card[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of hand) { const v = valueOf(g.config, c); m.set(v, (m.get(v) ?? 0) + 1); }
  return m;
}

/** cards to give back: lowest singletons first */
export function chooseGive(g: ArGame, seat: number, n: number): Card[] {
  const hand = sortAr(g.config, g.hands[seat]);
  const gr = groups(g, hand);
  return hand.slice().sort((a, b) => {
    const va = valueOf(g.config, a), vb = valueOf(g.config, b);
    return (gr.get(va)! > 1 ? 1 : 0) - (gr.get(vb)! > 1 ? 1 : 0) || va - vb;
  }).slice(0, n);
}

export function arPolicy(g: ArGame): ArAction {
  if (g.phase === 'exchange') { const ex = g.exchanges[0]; return { kind: 'give', cards: chooseGive(g, ex.giver, ex.n) }; }
  const opts = arOptions(g);
  if (!opts.length) return { kind: 'pass' };
  const hand = g.hands[g.turn];
  const gr = groups(g, hand);
  const order = valueOrder(g.config);
  const hi = order[order.length - 1];
  const top = lastPlay(g);
  // can I finish right now (or with one more unbeatable lead)?
  const fin = opts.find((o) => o.length === hand.length);
  if (fin) return { kind: 'play', cards: fin };
  if (!top) {
    // lead: lowest value, the whole group; keep the highest value for later unless it's all we have
    const vals = [...gr.keys()].sort((a, b) => a - b);
    const v = vals.length > 1 && vals[0] === hi ? vals[1] : vals[0];
    const cs = hand.filter((c) => valueOf(g.config, c) === v);
    return { kind: 'play', cards: g.config.bomb && cs.length === 4 && vals.length > 1 ? cs.slice(0, 3) : cs };
  }
  let best: Card[] | null = null;
  let bc = Infinity;
  for (const o of opts) {
    const v = valueOf(g.config, o[0]);
    const size = gr.get(v)!;
    let cost = order.indexOf(v) + 3 * (size - o.length);
    if (g.config.bomb && size === 4) cost += 8;
    if (cost < bc) { bc = cost; best = o; }
  }
  const v = valueOf(g.config, best![0]);
  const idx = order.indexOf(v);
  // save top cards while the hand is still big
  if (idx >= order.length - 2 && hand.length > 4 && best!.length === 1) return { kind: 'pass' };
  return { kind: 'play', cards: best! };
}

export function applyAr(g: ArGame, a: ArAction): ArGame {
  if (a.kind === 'give') return arGive(g, a.cards);
  if (a.kind === 'pass') return arPass(g);
  return arPlay(g, a.cards);
}

const key = (c: Card) => `${c.suit}${c.rank}`;

function sample(g: ArGame, me: number, rng: () => number): ArGame {
  const known = new Map<string, number>(); // cards I gave or received knowledge of
  for (const gf of g.gifts) if (gf.from === me) for (const c of gf.cards) known.set(key(c), gf.to);
  const seen = new Set<string>([...g.hands[me].map(key), ...g.played.map(key)]);
  const unknown = shuffle(fullDeck().filter((c) => !seen.has(key(c))), rng);
  const n = g.config.players;
  const hands: Card[][] = Array.from({ length: n }, (_, s) => (s === me ? g.hands[me].slice() : []));
  const rest: Card[] = [];
  for (const c of unknown) {
    const o = known.get(key(c));
    if (o !== undefined && hands[o].length < g.hands[o].length) hands[o].push(c); else rest.push(c);
  }
  let i = 0;
  for (let s = 0; s < n; s++) if (s !== me) while (hands[s].length < g.hands[s].length) hands[s].push(rest[i++]);
  return { ...g, hands: hands.map((h) => sortAr(g.config, h)), events: [] };
}

function rollout(g0: ArGame, me: number): number {
  let g = g0;
  const n = g.config.players;
  for (let i = 0; i < 400 && g.phase === 'play'; i++) {
    if (g.out.includes(me)) break;
    g = applyAr(g, arPolicy(g));
  }
  const pos = g.out.indexOf(me);
  if (pos >= 0) return n - 1 - pos;
  // still playing: estimate by remaining cards vs others
  const mine = g.hands[me].length;
  const better = g.hands.filter((h, s) => s !== me && !g.out.includes(s) && h.length < mine).length;
  return n - 1 - g.out.length - better;
}

export function aiArAction(g: ArGame, level: AiLevel, rng: () => number = Math.random): ArAction {
  if (g.phase === 'exchange') {
    const ex = g.exchanges[0];
    if (level === 1) return { kind: 'give', cards: shuffle(g.hands[ex.giver], rng).slice(0, ex.n) };
    return { kind: 'give', cards: chooseGive(g, ex.giver, ex.n) };
  }
  const opts = arOptions(g);
  if (level === 1) {
    if (!opts.length || (canPass(g) && rng() < 0.15)) return canPass(g) ? { kind: 'pass' } : { kind: 'play', cards: opts[0] };
    return { kind: 'play', cards: opts[Math.floor(rng() * opts.length)] };
  }
  if (level === 2 || opts.length === 0) return opts.length ? arPolicy(g) : { kind: 'pass' };
  const cands: ArAction[] = opts.map((cards) => ({ kind: 'play', cards }));
  if (canPass(g)) cands.push({ kind: 'pass' });
  if (cands.length === 1) return cands[0];
  const me = g.turn;
  const sc = new Array(cands.length).fill(0);
  const t0 = performance.now();
  let k = 0;
  while (k < budget.samples && (k < 10 || performance.now() - t0 < budget.ms)) {
    const s = sample(g, me, rng);
    cands.forEach((a, i) => { sc[i] += rollout(applyAr(s, a), me); });
    k++;
  }
  let b = 0;
  for (let i = 1; i < cands.length; i++) if (sc[i] > sc[b]) b = i;
  return cands[b];
}
