import { describe, expect, it } from 'vitest';
import type { Card } from '../src/core/cards';
import { mulberry32 } from '../src/core/cards';
import type { HoseGame } from '../src/games/hoseabe/state';
import { handValue, hoseActor, hoseDealer, hoseKnock, hoseSwap, isHose, newHose, nextHoseRound, normalizeHose, payments } from '../src/games/hoseabe/state';
import { aiHoseAction, applyHose, setHoseBudget } from '../src/games/hoseabe/ai';

setHoseBudget({ ms: 3, samples: 6 });
const C = (suit: Card['suit'], rank: Card['rank']): Card => ({ suit, rank });

describe('Hose abe', () => {
  it('hand values', () => {
    expect(handValue([C('S', 14), C('S', 13), C('S', 10)])).toBe(31);
    expect(isHose([C('S', 14), C('S', 13), C('S', 9)])).toBe(false);
    expect(handValue([C('S', 14), C('S', 13), C('S', 9)])).toBe(30);
    expect(handValue([C('S', 7), C('R', 7), C('E', 7)])).toBe(30.5);
    expect(handValue([C('S', 6), C('R', 14), C('R', 8)])).toBe(19);
    expect(handValue([C('S', 6), C('R', 9), C('E', 8)])).toBe(9);
  });

  it('payments and options', () => {
    const cfg = normalizeHose({});
    expect(payments(cfg, [0, 1, 2, 3], [20, 15, 15, 30], 'knock', null, 0)).toEqual([0, 1, 1, 0]);
    expect(payments(normalizeHose({ under21: true }), [0, 1, 2, 3], [20, 15, 25, 30], 'knock', null, null)).toEqual([1, 1, 0, 0]);
    expect(payments(normalizeHose({ knockerDouble: true }), [0, 1, 2, 3], [10, 15, 25, 30], 'knock', null, 0)).toEqual([2, 0, 0, 0]);
    expect(payments(cfg, [0, 1, 2, 3], [31, 15, 25, 30], 'fire', 0, null)).toEqual([0, 1, 1, 1]);
  });

  it('dealer, swap, knock and showdown', () => {
    let g: HoseGame = newHose(normalizeHose({ players: 3 }), mulberry32(4));
    if (g.phase !== 'dealer') return;
    g = hoseDealer(g, true);
    if (g.phase !== 'play') return;
    expect(g.middle.length).toBe(3);
    const me = g.turn;
    const h = g.hands[me][0], m = g.middle[0];
    g = hoseSwap(g, h, m);
    if (g.phase !== 'play') return;
    expect(g.middle.some((c) => c.suit === h.suit && c.rank === h.rank)).toBe(true);
    g = hoseKnock(g);
    expect(g.knocker).not.toBeNull();
    let guard = 0;
    while (g.phase === 'play' && guard++ < 10) g = applyHose(g, aiHoseAction(g, 2));
    expect(g.phase === 'roundEnd' || g.phase === 'gameOver').toBe(true);
  });

  it('full AI games end with one winner', () => {
    for (const players of [2, 3, 4, 7] as const) for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(players * 10 + lv);
      let g = newHose(normalizeHose({ players, fire: lv === 3, under21: lv === 1, loch: true, swap3Knock: lv === 2 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 20000) g = g.phase === 'roundEnd' ? nextHoseRound(g, rng) : applyHose(g, aiHoseAction(g, lv, rng));
      expect(g.phase).toBe('gameOver');
      expect(g.finished.length).toBe(players);
      void hoseActor;
    }
  });
});
