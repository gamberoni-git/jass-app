/**
 * Chratze computer players.
 * L1: simple. L2: hand-strength bidding, keep trumps and Aces, win tricks cheaply, gang up on the Chratzer.
 * L3: Monte-Carlo (sampled hidden hands consistent with voids) for bids and card play, L2 rollouts, scored with the
 * real pot settlement.
 */
import type { Card } from '../../core/cards';
import { fullDeck, shuffle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { Bid, ChGame } from './state';
import { activeSeats, chBid, chDiscard, chExchange, chLegal, chPlay, chSwapSix, exchanger, legalBids, sixHolder, trickWinner } from './state';

const CT = 2.3, MT = 0.7;
const budget = { ms: 300, samples: 250 };
export function setChBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

export type ChAction = { kind: 'bid'; bid: Bid } | { kind: 'six' } | { kind: 'exchange'; cards: Card[] } | { kind: 'discard'; card: Card } | { kind: 'play'; card: Card };

export function applyCh(g: ChGame, a: ChAction, rng: () => number = Math.random): ChGame {
  switch (a.kind) {
    case 'bid': return chBid(g, a.bid, rng);
    case 'six': return chSwapSix(g);
    case 'exchange': return chExchange(g, a.cards);
    case 'discard': return chDiscard(g, a.card);
    case 'play': return chPlay(g, a.card);
  }
}

const cardStrength = (g: ChGame, c: Card) => {
  if (c.suit === g.trump) return c.rank >= 13 ? 1 : c.rank >= 11 ? 0.8 : 0.55;
  return c.rank === 14 ? 0.7 : c.rank === 13 ? 0.3 : 0;
};
export const handStrength = (g: ChGame, h: Card[]) => h.reduce((a, c) => a + cardStrength(g, c), 0);
const keepCard = (g: ChGame, c: Card) => c.suit === g.trump || c.rank === 14;

function exchangeChoice(g: ChGame, s: number): Card[] {
  return g.hands[s].filter((c) => !keepCard(g, c));
}

export function chPolicy(g: ChGame): ChAction {
  if (g.phase === 'bid') {
    const s = g.bidTurn;
    const st = handStrength(g, g.hands[s]) + 0.35; // the exchange helps
    const lb = legalBids(g);
    if (lb.includes('chratze') && st >= CT) return { kind: 'bid', bid: 'chratze' };
    return { kind: 'bid', bid: st >= MT ? 'mitgo' : 'weg' };
  }
  if (g.phase === 'exchange') {
    const s = exchanger(g);
    if (sixHolder(g) === s && g.sixSwapped === null && g.upcard.rank !== 6) return { kind: 'six' };
    return { kind: 'exchange', cards: exchangeChoice(g, s) };
  }
  if (g.phase === 'discard') {
    const h = g.hands[exchanger(g)];
    return { kind: 'discard', card: h.slice().sort((a, b) => cardStrength(g, a) - cardStrength(g, b) || a.rank - b.rank)[0] };
  }
  const legal = chLegal(g);
  const me = g.turn;
  const c = g.chratzer!;
  const low = (cs: Card[]) => cs.slice().sort((a, b) => (a.suit === g.trump ? 20 : 0) + a.rank - ((b.suit === g.trump ? 20 : 0) + b.rank))[0];
  if (!g.trick.length) {
    const trumps = legal.filter((x) => x.suit === g.trump).sort((a, b) => b.rank - a.rank);
    if (me === c && trumps.length >= 2) return { kind: 'play', card: trumps[0] };
    const aces = legal.filter((x) => x.rank === 14 && x.suit !== g.trump);
    if (aces.length) return { kind: 'play', card: aces[0] };
    return { kind: 'play', card: low(legal) };
  }
  const winners = legal.filter((x) => trickWinner([...g.trick, { seat: me, card: x }], g.trump) === me);
  const curW = trickWinner(g.trick, g.trump);
  const target = me === c ? 2 : 1;
  const relaxed = me !== c && g.tricks[me] >= target && curW !== c;
  if (winners.length && !relaxed) return { kind: 'play', card: low(winners) };
  return { kind: 'play', card: low(legal) };
}

const key = (x: Card) => `${x.suit}${x.rank}`;

/** Deal unknown cards to the other active players (play phase), respecting voids. */
function samplePlay(g: ChGame, me: number, rng: () => number): ChGame | null {
  const seen = new Set<string>([...g.hands[me].map(key), ...g.played.map(key), key(g.upcard)]);
  const pool = fullDeck().filter((x) => !seen.has(key(x)));
  const others = activeSeats(g).filter((s) => s !== me);
  for (let attempt = 0; attempt < 30; attempt++) {
    const sh = shuffle(pool, rng);
    const hands = g.hands.map((h, s) => (s === me ? h.slice() : []));
    let ok = true;
    for (const s of others) {
      const need = g.hands[s].length;
      const fits = (x: Card) => attempt > 20 || (!g.voids[s].includes(x.suit) && !(g.noTrump[s] && x.suit === g.trump));
      for (let i = 0; i < sh.length && hands[s].length < need; i++) if (fits(sh[i])) { hands[s].push(sh[i]); sh.splice(i, 1); i--; }
      if (hands[s].length < need) { ok = false; break; }
    }
    if (ok) return { ...g, hands, events: [] };
  }
  return null;
}

/** Sample a full deal for the bidding phase (others' hands and the stock). */
function sampleBid(g: ChGame, me: number, rng: () => number): ChGame {
  const seen = new Set<string>([...g.hands[me].map(key), key(g.upcard)]);
  const sh = shuffle(fullDeck().filter((x) => !seen.has(key(x))), rng);
  const hands = g.hands.map((h, s) => (s === me ? h.slice() : sh.splice(0, h.length)));
  return { ...g, hands, stock: sh, events: [] };
}

function rollout(g0: ChGame, me: number, rng: () => number): number {
  let g = g0;
  const base = g0.results.length;
  for (let i = 0; i < 200 && g.results.length === base && (g.phase === 'bid' || g.phase === 'exchange' || g.phase === 'discard' || g.phase === 'play'); i++) {
    const before = g.dealer;
    g = applyCh(g, chPolicy(g), rng);
    if (g.phase === 'bid' && g.dealer !== before) return 0; // redeal
  }
  if (g.results.length === base) return 0;
  return g.results[g.results.length - 1].delta[me];
}

function mc(g: ChGame, me: number, cands: ChAction[], sampler: (g: ChGame) => ChGame | null, rng: () => number): ChAction {
  const sc = new Array(cands.length).fill(0);
  const t0 = performance.now();
  let n = 0;
  while (n < budget.samples && (n < 16 || performance.now() - t0 < budget.ms)) {
    const s = sampler(g);
    if (!s) break;
    cands.forEach((a, i) => { sc[i] += rollout(applyCh(s, a, rng), me, rng); });
    n++;
  }
  if (!n) return cands[0];
  let b = 0;
  for (let i = 1; i < cands.length; i++) if (sc[i] > sc[b] + 1e-9) b = i;
  return cands[b];
}

export function aiChAction(g: ChGame, level: AiLevel, rng: () => number = Math.random): ChAction {
  if (level === 1) {
    if (g.phase === 'bid') {
      const st = handStrength(g, g.hands[g.bidTurn]);
      const lb = legalBids(g);
      if (lb.includes('chratze') && st >= 1.6 + rng() * 0.6) return { kind: 'bid', bid: 'chratze' };
      return { kind: 'bid', bid: st + rng() * 0.6 >= 0.9 ? 'mitgo' : 'weg' };
    }
    if (g.phase === 'play') { const l = chLegal(g); return rng() < 0.4 ? { kind: 'play', card: l[Math.floor(rng() * l.length)] } : chPolicy(g); }
    return chPolicy(g);
  }
  if (level === 2) return chPolicy(g);
  if (g.phase === 'bid') {
    const me = g.bidTurn;
    const cands: ChAction[] = legalBids(g).map((bid) => ({ kind: 'bid', bid }));
    return mc(g, me, cands, (x) => sampleBid(x, me, rng), rng);
  }
  if (g.phase === 'play') {
    const me = g.turn;
    const legal = chLegal(g);
    if (legal.length === 1) return { kind: 'play', card: legal[0] };
    return mc(g, me, legal.map((card) => ({ kind: 'play', card })), (x) => samplePlay(x, me, rng), rng);
  }
  return chPolicy(g);
}

