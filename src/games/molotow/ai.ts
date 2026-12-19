/**
 * Molotow computer players: avoid points.
 * L1: partly random, otherwise the L2 policy.
 * L2: avoid winning tricks, dump high and valuable cards on others' tricks, set trump in a suit you hardly hold.
 * L3: Monte-Carlo over sampled hidden hands (consistent with voids) with L2 rollouts, minimising own points
 *     relative to the others.
 */
import type { Card } from '../../core/cards';
import { beats, cardPoints, isTrump, rankStrength, trickWinnerIndex } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { cloneHandState, effMode, handOver } from '../schieber/state';
import { makeView, sampleHands } from '../schieber/ai';
import type { MolotowGame } from './state';
import { matchPlayerOf, molotowApply, molotowLegal, strokesFor, tischweisOf, trickPointsOf } from './state';

const budget = { cardMs: 350, cardSamples: 250 };
export function setMolotowBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

export function avoidPolicy(h: HandState): Card {
  const seat = h.turn;
  const m = effMode(h);
  const legal = molotowLegal(h);
  if (legal.length === 1) return legal[0];
  const str = (c: Card) => rankStrength(c, m) + (isTrump(c, m) ? 50 : 0);
  if (h.trick.length === 0) return legal.slice().sort((a, b) => str(a) - str(b) || cardPoints(a, m) - cardPoints(b, m))[0];
  const led = h.trick[0].card.suit;
  const cur = h.trick[trickWinnerIndex(h.trick, m)].card;
  const losers = legal.filter((c) => !beats(c, cur, led, m));
  const hand = h.hands[seat];
  const void_ = !hand.some((c) => c.suit === led);
  if (losers.length) {
    if (void_ && m.kind === 'obenabe') {
      // this card sets trump: choose a suit we hardly hold, and get rid of a valuable card
      const cnt = (s: string) => hand.filter((c) => c.suit === s).length;
      return losers.sort((a, b) => (cardPoints(b, m) + rankStrength(b, m) * 0.5 - 6 * cnt(b.suit)) - (cardPoints(a, m) + rankStrength(a, m) * 0.5 - 6 * cnt(a.suit)))[0];
    }
    return losers.sort((a, b) => cardPoints(b, m) + str(b) * 0.5 - (cardPoints(a, m) + str(a) * 0.5))[0];
  }
  // we will (probably) win: give as few points as possible, but use the chance to shed a high card
  return legal.slice().sort((a, b) => cardPoints(a, m) - cardPoints(b, m) || str(b) - str(a))[0];
}

function evalFor(h: HandState, me: number, tischweis: boolean, striche = false): number {
  const t = trickPointsOf(h);
  if (striche) {
    const st = strokesFor(t, matchPlayerOf(h));
    const o = st.filter((_, i) => i !== me);
    return 10 * (st[me] - o.reduce((a, b) => a + b, 0) / o.length) - t[me] * 0.02;
  }
  const tw = tischweis ? tischweisOf(h, true) : t.map(() => 0);
  const raw = t.map((v, i) => v + tw[i]);
  const others = raw.filter((_, i) => i !== me);
  return others.reduce((s, v) => s + v, 0) / others.length - raw[me];
}

export function aiMolotowCard(g: MolotowGame, level: AiLevel, rng: () => number = Math.random): Card {
  const hs = g.hs;
  const me = hs.turn;
  const legal = molotowLegal(hs);
  if (legal.length === 1) return legal[0];
  if (level === 1) return rng() < 0.4 ? legal[Math.floor(rng() * legal.length)] : avoidPolicy(hs);
  if (level === 2) return avoidPolicy(hs);
  const view = makeView({ hs, chooser: -1, weisResolved: false, weisWinnerTeam: null, weisDecl: [], config: { matchBonus: 0 } }, me);
  const scores = new Array(legal.length).fill(0);
  const t0 = performance.now();
  let n = 0;
  while (n < budget.cardSamples && (n < 16 || performance.now() - t0 < budget.cardMs)) {
    const hands = sampleHands(view, rng);
    if (!hands) break;
    legal.forEach((c, i) => {
      const sim = cloneHandState(view.hs);
      sim.hands = hands.map((x) => x.slice());
      molotowApply(sim, c);
      while (!handOver(sim)) molotowApply(sim, avoidPolicy(sim));
      scores[i] += evalFor(sim, me, g.config.tischweis, g.config.striche);
    });
    n++;
  }
  let best = 0;
  for (let i = 1; i < legal.length; i++) if (scores[i] > scores[best]) best = i;
  return legal[best];
}
