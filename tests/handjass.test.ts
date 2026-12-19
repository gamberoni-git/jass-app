import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { HandjassGame } from '../src/games/handjass/state';
import { newHandjass, normalizeHandjass, decideSwap, decideDrop, playHandjassCard, nextHandjassHand, handjassActor, strokesFor } from '../src/games/handjass/state';
import { aiDrop, aiSwap, aiHandjassCard, setHandjassBudget } from '../src/games/handjass/ai';
import { legalFor } from '../src/games/schieber/state';

setHandjassBudget({ cardMs: 5, cardSamples: 10, dropSamples: 8, dropMs: 20 });
const toPlay = (g: HandjassGame) => { while (g.phase === 'swap' || g.phase === 'drop') g = g.phase === 'swap' ? decideSwap(g, true) : decideDrop(g, false); return g; };
const playOut = (g: HandjassGame) => { while (g.phase === 'play') g = playHandjassCard(g, legalFor(g.hs!)[0]); return g; };

describe('Handjass', () => {
  it('4 players: 9 cards, dealer turns up his last card as trump', () => {
    const g = newHandjass(normalizeHandjass({}), mulberry32(1));
    expect(g.hands.map((h) => h.length)).toEqual([9, 9, 9, 9]);
    expect(g.turnedOwner).toBe(g.dealer);
    expect(g.hands[g.dealer].some((c) => c.suit === g.turned.suit && c.rank === g.turned.rank)).toBe(true);
    expect(g.order[0]).toBe((g.dealer + 1) % 4);
  });

  it('3 players: blind hand, the trump 6 may be exchanged', () => {
    for (let s = 1; s < 40; s++) {
      const g = newHandjass(normalizeHandjass({ players: 3 }), mulberry32(s));
      expect(g.hands.map((h) => h.length)).toEqual([9, 9, 9]);
      expect(g.hands.flat().some((c) => c.suit === g.turned.suit && c.rank === g.turned.rank)).toBe(false);
      if (g.phase === 'swap') {
        const t = g.turned;
        const ng = decideSwap(g, true);
        expect(ng.hands[g.swapSeat!].some((c) => c.suit === t.suit && c.rank === t.rank)).toBe(true);
        expect(ng.turned).toEqual({ suit: t.suit, rank: 6 });
        return;
      }
    }
    throw new Error('no swap situation found');
  });

  it('strokes: top two +1, potato below 26, tie for second gives nothing, all-but-one potatoes = 2', () => {
    expect(strokesFor([60, 50, 30, 17], 26)).toEqual([1, 1, 0, -1]);
    expect(strokesFor([60, 40, 40, 17], 26)).toEqual([1, 0, 0, -1]);
    expect(strokesFor([100, 20, 20, 17], 26)).toEqual([2, -1, -1, -1]);
    expect(strokesFor([90, 67], 26)).toEqual([1, 0]);
    expect(strokesFor([20, 10], 26)).toEqual([-1, -1]);
  });

  it('dropping: everybody but one drops -> 2 strokes', () => {
    let g = newHandjass(normalizeHandjass({}), mulberry32(3));
    const last = g.order[3];
    g = decideDrop(g, true); g = decideDrop(g, true); g = decideDrop(g, true);
    expect(g.phase).toBe('handEnd');
    expect(g.strokes[last]).toBe(2);
  });

  it('a played hand totals 157 + weis + Stöck', () => {
    let g = toPlay(newHandjass(normalizeHandjass({}), mulberry32(4)));
    g = playOut(g);
    const r = g.results[0];
    expect(r.points.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(157);
  });

  it('AI games end with a loser at every level', () => {
    for (const players of [4, 3] as const) for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(30 + lv + players);
      let g = newHandjass(normalizeHandjass({ players, target: 3 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 5000) {
        if (g.phase === 'handEnd') { g = nextHandjassHand(g, rng); continue; }
        void handjassActor(g);
        if (g.phase === 'swap') g = decideSwap(g, aiSwap());
        else if (g.phase === 'drop') g = decideDrop(g, aiDrop(g, lv, rng));
        else g = playHandjassCard(g, aiHandjassCard(g, lv, rng));
      }
      expect(g.phase).toBe('gameOver');
      expect(g.finished.length).toBe(players);
    }
  });
});
