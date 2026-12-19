import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newSchellen, nextSchellenHand, normalizeSchellen, playSchellenCard, roundPoints, roundStrokes, schellenLegal } from '../src/games/schellen/state';
import { aiSchellenCard, setSchellenBudget } from '../src/games/schellen/ai';

setSchellenBudget({ cardMs: 5, cardSamples: 10 });

function run(cfg: Parameters<typeof normalizeSchellen>[0], lv: 1 | 2 | 3, seed: number) {
  const rng = mulberry32(seed);
  let g = newSchellen(normalizeSchellen(cfg), rng);
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 5000) g = g.phase === 'handEnd' ? nextSchellenHand(g, rng) : playSchellenCard(g, aiSchellenCard(g, lv, rng));
  return g;
}

describe('Schellenjass', () => {
  it('deals 12 / 9 / 7 cards (5 players without Schilten 7)', () => {
    expect(newSchellen(normalizeSchellen({ players: 3 }), mulberry32(1)).hs.hands.map((h) => h.length)).toEqual([12, 12, 12]);
    expect(newSchellen(normalizeSchellen({ players: 4 }), mulberry32(1)).hs.hands.map((h) => h.length)).toEqual([9, 9, 9, 9]);
    const g5 = newSchellen(normalizeSchellen({ players: 5 }), mulberry32(1));
    expect(g5.hs.hands.map((h) => h.length)).toEqual([7, 7, 7, 7, 7]);
    expect(g5.hs.hands.flat().some((c) => c.suit === 'H' && c.rank === 7)).toBe(false);
  });

  it('scores Turi and strokes', () => {
    expect(roundPoints([2, 3, 4, 0], false)).toEqual({ points: [2, 3, 4, 0], turi: null });
    expect(roundPoints([9, 0, 0, 0], false).points).toEqual([0, 9, 9, 9]);
    expect(roundPoints([0, 9, 0, 0], true).points).toEqual([0, -9, 0, 0]);
    expect(roundStrokes([2, 4, 3, 0])).toEqual([1, 0, 1, 1]);
    expect(roundStrokes([0, 0, 9, 0])).toEqual([0, 0, 3, 0]);
  });

  it('no Schellen in the first trick when the option is on and avoidable', () => {
    for (let s = 1; s < 30; s++) {
      const g = newSchellen(normalizeSchellen({ noSchellenFirstTrick: true }), mulberry32(s));
      const legal = schellenLegal(g.hs, g.config);
      if (g.hs.hands[g.hs.turn].some((c) => c.suit !== 'S')) expect(legal.every((c) => c.suit !== 'S')).toBe(true);
    }
  });

  it('full AI games end correctly in all modes', () => {
    for (const players of [3, 4, 5] as const) for (const lv of [1, 2, 3] as const) {
      const g = run({ players, rounds: 3 }, lv, players * 10 + lv);
      expect(g.results.length).toBe(3);
      for (const r of g.results) expect(r.schellen.reduce((a, b) => a + b, 0)).toBe(9);
      expect(g.finished.length).toBe(players);
    }
    const gp = run({ endBy: 'points', pointLimit: 15 }, 2, 7);
    expect(Math.max(...gp.scores)).toBeGreaterThanOrEqual(15);
    const gs = run({ endBy: 'striche', strokeTarget: 3, players: 4 }, 2, 9);
    expect(gs.finished.length).toBe(4);
    const loser = gs.finished[3];
    expect(gs.finished.slice(0, 3).every((s) => gs.scores[s] >= 3)).toBe(true);
    expect(gs.scores[loser]).toBeLessThan(3 + 3);
  });

  it('French cards count Herz', () => {
    const g = run({ penalty: 'R', rounds: 1 }, 2, 3);
    expect(g.results[0].schellen.reduce((a, b) => a + b, 0)).toBe(9);
  });
});
