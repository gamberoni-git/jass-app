/**
 * Schellenjass computer players: avoid taking Schellen.
 * L1: partly random. L2: dump high cards and Schellen on others' tricks, duck under the current winner.
 * L3: Monte-Carlo with sampled hidden hands (consistent with voids) and L2 rollouts.
 */
import type { Card } from '../../core/cards';
import { beats, rankStrength, trickWinnerIndex } from '../schieber/rules';
import type { AiLevel, HandState } from '../schieber/state';
import { applyPlay, cloneHandState, handOver } from '../schieber/state';
import { makeView, sampleHands } from '../schieber/ai';
import type { SchellenConfig, SchellenGame } from './state';
import { isSchelle as isS, roundPoints, roundStrokes, schellenLegal, schellenOf } from './state';

const budget = { cardMs: 350, cardSamples: 250 };
export function setSchellenBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }
const OB = { kind: 'obenabe' } as const;

export function schellenPolicy(h: HandState, cfg: Pick<SchellenConfig, 'noSchellenFirstTrick' | 'penalty'>): Card {
  const legal = schellenLegal(h, cfg);
  if (legal.length === 1) return legal[0];
  const str = (c: Card) => rankStrength(c, OB);
  const isSchelle = (c: Card) => isS(c, cfg.penalty);
  if (h.trick.length === 0) return legal.slice().sort((a, b) => str(a) - str(b) || Number(isSchelle(a)) - Number(isSchelle(b)))[0];
  const led = h.trick[0].card.suit;
  const cur = h.trick[trickWinnerIndex(h.trick, OB)].card;
  const losers = legal.filter((c) => !beats(c, cur, led, OB));
  if (losers.length) return losers.sort((a, b) => Number(isSchelle(b)) * 20 + str(b) - (Number(isSchelle(a)) * 20 + str(a)))[0];
  const lastToPlay = h.trick.length === h.n - 1;
  const trickHasSchellen = h.trick.some((p) => isSchelle(p.card));
  // must win: if last (or the trick is clean) shed the highest card, otherwise take it as low as possible
  if (lastToPlay || !trickHasSchellen) return legal.slice().sort((a, b) => str(b) - str(a) || Number(isSchelle(a)) - Number(isSchelle(b)))[0];
  return legal.slice().sort((a, b) => str(a) - str(b))[0];
}

function value(h: HandState, me: number, cfg: SchellenConfig): number {
  const counts = schellenOf(h, cfg.penalty);
  if (cfg.endBy === 'striche') return roundStrokes(counts)[me] * 10;
  const p = roundPoints(counts, cfg.turiMinus).points;
  const others = p.filter((_, i) => i !== me);
  return others.reduce((s, v) => s + v, 0) / others.length - p[me];
}

export function aiSchellenCard(g: SchellenGame, level: AiLevel, rng: () => number = Math.random): Card {
  const hs = g.hs;
  const me = hs.turn;
  const legal = schellenLegal(hs, g.config);
  if (legal.length === 1) return legal[0];
  if (level === 1) return rng() < 0.4 ? legal[Math.floor(rng() * legal.length)] : schellenPolicy(hs, g.config);
  if (level === 2) return schellenPolicy(hs, g.config);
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
      applyPlay(sim, c);
      while (!handOver(sim)) applyPlay(sim, schellenPolicy(sim, g.config));
      scores[i] += value(sim, me, g.config);
    });
    n++;
  }
  let best = 0;
  for (let i = 1; i < legal.length; i++) if (scores[i] > scores[best]) best = i;
  return legal[best];
}
