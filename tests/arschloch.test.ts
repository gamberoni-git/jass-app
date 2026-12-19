import { describe, expect, it } from 'vitest';
import type { Card } from '../src/core/cards';
import { mulberry32 } from '../src/core/cards';
import type { ArGame } from '../src/games/arschloch/state';
import { arActor, arGive, arOptions, arPass, arPlay, newAr, nextArRound, normalizeAr } from '../src/games/arschloch/state';
import { aiArAction, applyAr, setArBudget } from '../src/games/arschloch/ai';

setArBudget({ ms: 3, samples: 6 });
const C = (suit: Card['suit'], rank: Card['rank']): Card => ({ suit, rank });
function fixed(hands: Card[][], cfg = {}): ArGame {
  const g = newAr(normalizeAr({ players: 4, ...cfg }), mulberry32(1));
  return { ...g, hands, turn: 0, phase: 'play', pile: [], passes: 0, out: [], played: [] };
}

describe('Arschlöchle', () => {
  it('deals all 36 cards', () => {
    for (const p of [4, 5, 6, 7] as const) expect(newAr(normalizeAr({ players: p }), mulberry32(p)).hands.flat().length).toBe(36);
  });

  it('follow with same count, higher value; trick ends after all others pass', () => {
    let g = fixed([[C('S', 9), C('R', 9), C('E', 6)], [C('S', 10), C('R', 10), C('E', 7)], [C('S', 14)], [C('H', 6), C('H', 13), C('R', 13)]]);
    g = arPlay(g, [C('S', 9), C('R', 9)]);
    expect(arOptions(g).map((o) => o.map((c) => c.rank))).toEqual([[10, 10]]);
    g = arPlay(g, [C('S', 10), C('R', 10)]);
    g = arPass(g); // seat 2
    expect(g.turn).toBe(3);
    g = arPlay(g, [C('H', 13), C('R', 13)]);
    g = arPass(g); g = arPass(g); g = arPass(g); // 0, 1, 2 pass
    expect(g.pile.length).toBe(0);
    expect(g.turn).toBe(3);
  });

  it('variants: Stägele, six high, bomb', () => {
    let s = fixed([[C('S', 9)], [C('S', 11), C('R', 10)], [C('E', 6)], [C('H', 6)]], { staegele: true });
    s = arPlay(s, [C('S', 9)]);
    expect(arOptions(s).map((o) => o[0].rank)).toEqual([10]);
    let six = fixed([[C('S', 14)], [C('S', 6), C('R', 10)], [C('E', 7)], [C('H', 7)]], { sixHigh: true });
    six = arPlay(six, [C('S', 14)]);
    expect(arOptions(six).map((o) => o[0].rank)).toEqual([6]);
    let b = fixed([[C('S', 14), C('R', 14)], [C('S', 7), C('R', 7), C('E', 7), C('H', 7), C('H', 9)], [C('E', 6)], [C('H', 6)]], { bomb: true });
    b = arPlay(b, [C('S', 14), C('R', 14)]);
    expect(arOptions(b).map((o) => o.length)).toEqual([4]);
  });

  it('ranks and exchange', () => {
    const rng = mulberry32(5);
    let g = newAr(normalizeAr({ players: 4, rounds: 3 }), rng);
    while (g.phase === 'play') g = applyAr(g, aiArAction(g, 2, rng));
    expect(g.phase).toBe('handEnd');
    const order = g.out;
    expect(new Set(order).size).toBe(4);
    expect(g.scores[order[0]]).toBe(3);
    g = nextArRound(g, rng);
    expect(g.phase).toBe('exchange');
    expect(g.dealer).toBe(order[3]);
    expect(g.hands[order[0]].length).toBe(9 + 2);
    expect(arActor(g)).toBe(order[0]);
    g = arGive(g, g.hands[order[0]].slice(0, 2));
    expect(arActor(g)).toBe(order[1]);
    g = arGive(g, g.hands[order[1]].slice(0, 1));
    expect(g.phase).toBe('play');
    expect(g.hands.map((h) => h.length)).toEqual([9, 9, 9, 9]);
  });

  it('full AI games, all levels and player counts', () => {
    for (const players of [4, 5, 6, 7] as const) for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(players * 10 + lv);
      let g = newAr(normalizeAr({ players, rounds: 3, bomb: lv === 3, staegele: players === 5 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 20000) g = g.phase === 'handEnd' ? nextArRound(g, rng) : applyAr(g, aiArAction(g, lv, rng));
      expect(g.phase).toBe('gameOver');
      expect(g.finished.length).toBe(players);
    }
  });
});
