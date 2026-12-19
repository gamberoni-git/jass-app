import { describe, expect, it } from 'vitest';
import type { Card } from '../src/core/cards';
import { mulberry32 } from '../src/core/cards';
import type { ChGame } from '../src/games/chratze/state';
import { ANTE, chActor, chBid, chExchange, chLegal, newCh, nextChRound, normalizeCh, settle, trickWinner } from '../src/games/chratze/state';
import { aiChAction, applyCh, setChBudget } from '../src/games/chratze/ai';

setChBudget({ ms: 3, samples: 6 });
const C = (suit: Card['suit'], rank: Card['rank']): Card => ({ suit, rank });

describe('Chratze', () => {
  it('deal, ante and trump', () => {
    const g = newCh(normalizeCh({ players: 4 }), mulberry32(1));
    expect(g.hands.map((h) => h.length)).toEqual([4, 4, 4, 4]);
    expect(g.stock.length).toBe(36 - 16 - 1);
    expect(g.trump).toBe(g.upcard.suit);
    expect(g.pot).toBe(4 * ANTE);
    expect(g.marks).toEqual([-ANTE, -ANTE, -ANTE, -ANTE]);
  });

  it('nobody chratzes → redeal, pot stays', () => {
    let g = newCh(normalizeCh({ players: 3 }), mulberry32(2));
    const d = g.dealer;
    for (let i = 0; i < 3; i++) g = chBid(g, 'weg');
    expect(g.dealer).toBe((d + 1) % 3);
    expect(g.pot).toBe(3 * ANTE);
    expect(g.phase).toBe('bid');
  });

  it('follow suit, else trump; trick winner', () => {
    expect(trickWinner([{ seat: 0, card: C('S', 9) }, { seat: 1, card: C('S', 14) }, { seat: 2, card: C('R', 6) }], 'R')).toBe(2);
    expect(trickWinner([{ seat: 0, card: C('S', 9) }, { seat: 1, card: C('E', 14) }], 'R')).toBe(0);
    const g = { ...newCh(normalizeCh({ players: 2 }), mulberry32(3)) } as ChGame;
    const t: ChGame = { ...g, phase: 'play', trump: 'R', turn: 1, trick: [{ seat: 0, card: C('S', 9) }], hands: [[], [C('E', 6), C('R', 7), C('H', 14)]] };
    expect(chLegal(t).map((c) => c.suit)).toEqual(['R']);
  });

  it('settlement', () => {
    const base = newCh(normalizeCh({ players: 4 }), mulberry32(4));
    const g: ChGame = { ...base, pot: 12, chratzer: 0, bids: ['chratze', 'mitgo', 'mitgo', 'weg'], tricks: [2, 1, 1, 0] };
    expect(settle(g).delta).toEqual([8, 2, 2, 0]);
    expect(settle({ ...g, tricks: [1, 2, 1, 0] }).delta).toEqual([-6, 6, 6, 0]);
    expect(settle({ ...g, tricks: [4, 0, 0, 0] }).delta).toEqual([12, -3, -3, 0]);
  });

  it('exchange all four gives five, one discarded', () => {
    let g = newCh(normalizeCh({ players: 2 }), mulberry32(6));
    g = chBid(g, g.bidTurn === g.dealer ? 'chratze' : 'chratze');
    g = chBid(g, 'mitgo');
    const s = chActor(g);
    g = chExchange(g, g.hands[s].slice());
    expect(g.phase).toBe('discard');
    expect(g.hands[s].length).toBe(5);
  });

  it('full AI games', () => {
    for (const players of [2, 3, 4, 7] as const) for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(players * 10 + lv);
      let g = newCh(normalizeCh({ players, rounds: 3 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 20000) g = g.phase === 'roundEnd' ? nextChRound(g, rng) : applyCh(g, aiChAction(g, lv, rng), rng);
      expect(g.phase).toBe('gameOver');
      expect(g.marks.reduce((a, b) => a + b, 0) + g.pot).toBe(0);
    }
  });
});
