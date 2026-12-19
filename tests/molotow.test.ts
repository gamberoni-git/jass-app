import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newMolotow, normalizeMolotow, playMolotowCard, nextMolotowHand, molotowLegal, molotowApply, molotowDeck } from '../src/games/molotow/state';
import { aiMolotowCard, setMolotowBudget } from '../src/games/molotow/ai';
import { newHandState } from '../src/games/schieber/state';

setMolotowBudget({ cardMs: 5, cardSamples: 10 });

describe('Molotow', () => {
  it('deals by player count (5 players without Eicheln 7)', () => {
    expect(newMolotow(normalizeMolotow({ players: 3 }), mulberry32(1)).hs.hands.map((h) => h.length)).toEqual([12, 12, 12]);
    expect(newMolotow(normalizeMolotow({ players: 4 }), mulberry32(1)).hs.hands.map((h) => h.length)).toEqual([9, 9, 9, 9]);
    expect(newMolotow(normalizeMolotow({ players: 5 }), mulberry32(1)).hs.hands.map((h) => h.length)).toEqual([7, 7, 7, 7, 7]);
    expect(molotowDeck(5).some((c) => c.suit === 'E' && c.rank === 7)).toBe(false);
    expect(newMolotow(normalizeMolotow({ players: 6 }), mulberry32(1)).hs.hands.map((h) => h.length)).toEqual([6, 6, 6, 6, 6, 6]);
  });

  it('starts Obenabe; first card not following sets trump from the next trick on', () => {
    const hands = [
      [{ suit: 'R', rank: 14 }, { suit: 'E', rank: 6 }],
      [{ suit: 'R', rank: 6 }, { suit: 'E', rank: 14 }],
      [{ suit: 'S', rank: 9 }, { suit: 'E', rank: 7 }], // void in Rosen: sets Schellen trump
    ] as const;
    const hs = newHandState({ kind: 'obenabe' }, hands.map((h) => h.slice()) as never, 0, [0, 1, 2]);
    hs.points = [0, 0, 0] as never;
    molotowApply(hs, hands[0][0]);
    molotowApply(hs, hands[1][0]);
    expect(molotowLegal(hs).length).toBe(2); // void: anything
    const r = molotowApply(hs, hands[2][0]);
    expect(r.setter).toBe(2);
    expect(hs.tricks[0].winner).toBe(0); // the Schellen 9 did not trump in that trick
    expect(hs.mode).toEqual({ kind: 'trump', suit: 'S' });
  });

  it('full AI games: lowest total wins, all levels and player counts', () => {
    for (const players of [3, 4, 5, 6] as const) for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(players * 10 + lv);
      let g = newMolotow(normalizeMolotow({ players, rounds: 2 }), rng);
      while (g.phase !== 'gameOver') g = g.phase === 'handEnd' ? nextMolotowHand(g, rng) : playMolotowCard(g, aiMolotowCard(g, lv, rng));
      const sumTricks = g.results[0].tricks.reduce((a, b) => a + b, 0);
      expect(sumTricks).toBeGreaterThan(100); // total depends on when trump is set
      expect(g.winners!.every((w) => g.scores[w] === Math.min(...g.scores))).toBe(true);
    }
  });
});

import { strokesFor } from '../src/games/molotow/state';
describe('Strich-Molotow', () => {
  it('strokes', () => {
    expect(strokesFor([20, 40, 60, 37], null)).toEqual([1, 0, 0, 1]);
    expect(strokesFor([20, 20, 60, 57], null)).toEqual([1, 1, 0, 0]);
    expect(strokesFor([20, 20, 20, 97], null)).toEqual([0, 0, 0, 0]);
    expect(strokesFor([10, 30, 30, 87], null)).toEqual([1, 0, 0, 0]);
    expect(strokesFor([110, 20, 20, 7], null)).toEqual([0, 1, 1, 1]);
    expect(strokesFor([157, 0, 0, 0], 0)).toEqual([3, 0, 0, 0]);
    expect(strokesFor([50, 30, 77], null)).toEqual([0, 1, 0]);
  });
  it('full AI game with strokes', () => {
    const rng = mulberry32(99);
    let g = newMolotow(normalizeMolotow({ players: 4, rounds: 3, striche: true }), rng);
    while (g.phase !== 'gameOver') g = g.phase === 'handEnd' ? nextMolotowHand(g, rng) : playMolotowCard(g, aiMolotowCard(g, 3, rng));
    expect(g.scores.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(g.winners!.every((w) => g.scores[w] === Math.max(...g.scores))).toBe(true);
  });
});
