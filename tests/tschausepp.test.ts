import { describe, expect, it } from 'vitest';
import type { Card } from '../src/core/cards';
import { fullDeck, mulberry32 } from '../src/core/cards';
import type { TSGame } from '../src/games/tschausepp/state';
import { handPoints, newTS, nextTSHand, normalizeTS, tsDraw, tsLegal, tsPlay, tsSwap, tsWish } from '../src/games/tschausepp/state';
import { aiTSAction, applyAction, setTSBudget } from '../src/games/tschausepp/ai';

setTSBudget({ ms: 3, samples: 8 });
const C = (suit: Card['suit'], rank: Card['rank']): Card => ({ suit, rank });

function fixed(hands: Card[][], top: Card, cfg = {}): TSGame {
  const g = newTS(normalizeTS({ players: hands.length as 2 | 3 | 4, ...cfg }), mulberry32(1));
  const used = new Set([...hands.flat(), top].map((c) => c.suit + c.rank));
  return { ...g, hands, discard: [top], stock: fullDeck().filter((c) => !used.has(c.suit + c.rank)), turn: 0, dir: 1, voids: hands.map(() => []) };
}

describe('Tschau Sepp', () => {
  it('deals and counts points', () => {
    const g = newTS(normalizeTS({ players: 4, cards: 7 }), mulberry32(3));
    expect(g.hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
    expect(g.stock.length).toBe(36 - 28 - 1);
    expect(handPoints([C('S', 14), C('S', 11), C('S', 10), C('S', 6), C('S', 12), C('S', 13)])).toBe(11 + 20 + 10 + 6 + 3 + 4);
    expect(normalizeTS({ players: 5, cards: 7 }).cards).toBe(6);
  });

  it('suit or rank matches, Under on anything', () => {
    const g = fixed([[C('R', 9), C('E', 9), C('E', 11), C('E', 6)], [C('S', 6)]], C('R', 13));
    expect(tsLegal(g).map((c) => c.suit + c.rank).sort()).toEqual(['E11', 'R9']);
    const g2 = tsPlay(g, C('R', 9), false);
    expect(g2.turn).toBe(1);
    expect(tsLegal({ ...g2, hands: [g2.hands[0], [C('E', 9), C('S', 12)]] }).map((c) => c.suit + c.rank)).toEqual(['E9']);
  });

  it('7 stacks, 8 skips, 10 reverses, Ass forces suit, Under wishes', () => {
    let g = fixed([[C('R', 7), C('S', 6), C('S', 9)], [C('E', 7), C('E', 6), C('H', 6)], [C('S', 10), C('H', 9), C('H', 14)]], C('R', 13));
    g = tsPlay(g, C('R', 7), false);
    expect(g.pendingDraw).toBe(2);
    expect(tsLegal(g).map((c) => c.rank)).toEqual([7]);
    g = tsPlay(g, C('E', 7), false);
    expect(g.pendingDraw).toBe(4);
    expect(g.turn).toBe(2);
    g = tsDraw(g);
    expect(g.hands[2].length).toBe(7);
    expect(g.turn).toBe(0);

    let h = fixed([[C('R', 8), C('S', 6), C('S', 9)], [C('R', 6), C('E', 6)], [C('R', 10), C('H', 9)]], C('R', 13));
    h = tsPlay(h, C('R', 8), false);
    expect(h.turn).toBe(2);
    h = tsPlay(h, C('R', 10), false);
    expect(h.dir).toBe(-1);
    expect(h.turn).toBe(1);

    let a = fixed([[C('R', 14), C('S', 6), C('S', 9)], [C('R', 6), C('E', 14), C('E', 11)]], C('R', 13));
    a = tsPlay(a, C('R', 14), false);
    expect(tsLegal(a).map((c) => c.suit + c.rank).sort()).toEqual(['E11', 'R6']); // not the other Ass

    let u = fixed([[C('E', 11), C('S', 6), C('S', 9)], [C('R', 6), C('H', 7)]], C('R', 13));
    u = tsPlay(u, C('E', 11), false);
    expect(u.phase).toBe('wish');
    u = tsWish(u, 'H');
    expect(tsLegal(u).map((c) => c.suit + c.rank)).toEqual(['H7']);
  });

  it('Tschau / Sepp penalties and round end', () => {
    let g = fixed([[C('R', 9), C('R', 12)], [C('S', 6), C('S', 14)]], C('R', 13));
    g = tsPlay(g, C('R', 9), false); // forgot Tschau
    expect(g.hands[0].length).toBe(3);
    let s = fixed([[C('R', 9), C('R', 12)], [C('S', 6), C('S', 14)]], C('R', 13));
    s = tsPlay(s, C('R', 9), true);
    expect(s.hands[0].length).toBe(1);
    s = { ...s, turn: 0 };
    const forgot = tsPlay(s, C('R', 12), false);
    expect(forgot.hands[0].length).toBe(4);
    expect(forgot.phase).toBe('play');
    const done = tsPlay(s, C('R', 12), true);
    expect(done.phase).toBe('handEnd');
    expect(done.scores).toEqual([0, 6 + 11]);
  });

  it('6 swaps a card', () => {
    let g = fixed([[C('R', 6), C('S', 14), C('S', 9)], [C('E', 7), C('E', 8)]], C('R', 13));
    g = tsPlay(g, C('R', 6), false);
    expect(g.phase).toBe('swap');
    g = tsSwap(g, 1, C('S', 14), mulberry32(2));
    expect(g.hands[1].some((c) => c.suit === 'S' && c.rank === 14)).toBe(true);
    expect(g.hands[0].length).toBe(2);
    expect(g.hands[0].some((c) => c.suit === 'E')).toBe(true);
  });

  it('full AI games end (points and kids, all levels)', () => {
    for (const players of [2, 3, 4, 5] as const) for (const lv of [1, 2, 3] as const) for (const mode of ['points', 'kids'] as const) {
      const rng = mulberry32(players * 100 + lv * 10 + (mode === 'kids' ? 1 : 0));
      let g = newTS(normalizeTS({ players, mode, loseAt: 60 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 20000) g = g.phase === 'handEnd' ? nextTSHand(g, rng) : applyAction(g, aiTSAction(g, lv, rng), rng);
      expect(g.phase).toBe('gameOver');
      expect(g.finished.length).toBe(players);
      const total = g.hands.flat().length + g.stock.length + g.discard.length;
      expect(total).toBe(36);
    }
  });
});
