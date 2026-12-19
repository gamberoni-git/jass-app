import { describe, it, expect } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newDifferenzler, normalizeDiff, predict, predictor, playDiffCard, nextDiffHand, playerPoints, type DiffGame } from '../src/games/differenzler/state';
import { aiPredict, aiDiffCard } from '../src/games/differenzler/ai';

type L = 1 | 2 | 3;
export function playDiff(levels: L[], seed: number, cfg = {}, ms = 15) {
  const rng = mulberry32(seed);
  let g: DiffGame = newDifferenzler(normalizeDiff(cfg), rng);
  while (g.phase !== 'gameOver') {
    if (g.phase === 'handEnd') { g = nextDiffHand(g, rng); continue; }
    if (g.phase === 'predict') { g = predict(g, aiPredict(g, levels[predictor(g)], rng, ms * 2)); continue; }
    g = playDiffCard(g, aiDiffCard(g, levels[g.hs!.turn], rng, ms));
  }
  return g;
}

describe('differenzler', () => {
  it('trump = suit of the dealer\'s turned-up card, forehand leads', () => {
    const g = newDifferenzler(normalizeDiff({}), mulberry32(2));
    expect(g.mode).toEqual({ kind: 'trump', suit: g.trumpCard!.suit });
    expect(g.dealtHands[g.dealer].some((c) => c.suit === g.trumpCard!.suit && c.rank === g.trumpCard!.rank)).toBe(true);
    expect(g.hs!.leader).toBe((g.dealer + 1) % 4);
  });
  it('full game: 12 rounds, points add to 157, penalties = |prediction - points|', () => {
    const g = playDiff([2, 1, 2, 1], 3);
    expect(g.results.length).toBe(12);
    for (const r of g.results) {
      expect(r.points.reduce((a, b) => a + b, 0)).toBe(157);
      r.penalties.forEach((p, i) => expect(p).toBe(Math.abs(r.points[i] - r.predictions[i])));
    }
    expect(g.winners!.length).toBeGreaterThan(0);
  });
  it('options: reihum trump, weis, match bonus, exact bonus', () => {
    const g = playDiff([2, 2, 2, 2], 4, { trumpRule: 'reihum', weis: true, matchBonus: 100, exactBonus: 10, rounds: 4 });
    expect(g.results.map((r) => (r.mode as { suit: string }).suit)).toEqual(['E', 'R', 'H', 'S']);
    expect(playerPoints).toBeTypeOf('function');
  });
});
