import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { SidiGame } from '../src/games/sidi/state';
import { newSidi, normalizeSidi, sidiBid, sidiKontern, playSidiCard, nextSidiHand, bidAmounts, canDouble } from '../src/games/sidi/state';
import { aiSidiBid, aiSidiKontern, aiSidiCard, setSidiBudget } from '../src/games/sidi/ai';
import { legalFor } from '../src/games/schieber/state';
import { teamOf } from '../src/games/schieber/rules';

setSidiBudget({ cardMs: 5, cardSamples: 10, bidMs: 20 });
const R = { kind: 'trump', suit: 'R' } as const;
const playOut = (g: SidiGame) => { while (g.phase === 'play') g = playSidiCard(g, legalFor(g.hs!)[0]); return g; };

describe('Sidi Barani', () => {
  it('bidding: steps, mode, three passes end, declarer leads', () => {
    let g = newSidi(normalizeSidi({}), mulberry32(1));
    const first = g.bidTurn;
    expect(bidAmounts(g)[0]).toBe(50);
    expect(bidAmounts(g)[1]).toBe(55);
    expect(bidAmounts(g).at(-1)).toBe(157);
    expect(() => sidiBid(g, { type: 'bid', bid: { amount: 45, mode: R } })).toThrow();
    expect(() => sidiBid(g, { type: 'bid', bid: { amount: 60, mode: { kind: 'obenabe' } } })).toThrow(); // Obenabe off by default
    g = sidiBid(g, { type: 'bid', bid: { amount: 60, mode: R } });
    g = sidiBid(g, { type: 'pass' });
    g = sidiBid(g, { type: 'bid', bid: { amount: 80, mode: { kind: 'trump', suit: 'E' } } }); // partner overbids
    expect(g.declarer).toBe((first + 2) % 4);
    g = sidiBid(g, { type: 'pass' });
    g = sidiBid(g, { type: 'pass' }); // first player passes
    expect(g.phase).toBe('bid');
    g = sidiBid(g, { type: 'pass' });
    expect(g.phase).toBe('play');
    expect(g.hs!.leader).toBe((first + 2) % 4);
    expect(g.hs!.mode).toEqual({ kind: 'trump', suit: 'E' });
  });

  it('all pass: redeal with next dealer', () => {
    let g = newSidi(normalizeSidi({}), mulberry32(2));
    const d = g.dealer;
    for (let i = 0; i < 4; i++) g = sidiBid(g, { type: 'pass' });
    expect(g.phase).toBe('bid');
    expect(g.dealer).toBe((d + 1) % 4);
  });

  it('doubling and kontern multiply the bid; contract scoring', () => {
    for (let s = 1; s <= 12; s++) {
      let g = newSidi(normalizeSidi({}), mulberry32(s));
      const decl = g.bidTurn;
      g = sidiBid(g, { type: 'bid', bid: { amount: 70, mode: R } });
      expect(canDouble(g)).toBe(true);
      g = sidiBid(g, { type: 'double' });
      expect(g.phase).toBe('kontern');
      g = sidiKontern(g, s % 2 === 0);
      g = playOut(g);
      const r = g.results[0];
      const dt = teamOf(decl);
      expect(r.factor).toBe(s % 2 === 0 ? 4 : 2);
      expect(r.cardPoints[0] + r.cardPoints[1]).toBe(157);
      expect(r.made).toBe(r.cardPoints[dt] >= 70);
      expect(r.bonus[r.made ? dt : 1 - dt]).toBe(70 * r.factor);
      expect(r.total[0]).toBe(r.cardPoints[0] + r.weis[0] + r.stoeck[0] + r.bonus[0]);
    }
  });

  it('partner cannot double', () => {
    let g = newSidi(normalizeSidi({}), mulberry32(3));
    g = sidiBid(g, { type: 'bid', bid: { amount: 70, mode: R } });
    g = sidiBid(g, { type: 'pass' });
    expect(canDouble(g)).toBe(false); // partner's turn
  });

  it('bidding the maximum ends the auction', () => {
    let g = newSidi(normalizeSidi({}), mulberry32(4));
    g = sidiBid(g, { type: 'bid', bid: { amount: 157, mode: R } });
    expect(g.phase).toBe('play');
  });

  it('AI games reach the target at every level', () => {
    for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(70 + lv);
      let g = newSidi(normalizeSidi({ target: 600 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 3000) {
        if (g.phase === 'bid') g = sidiBid(g, aiSidiBid(g, lv, rng), rng);
        else if (g.phase === 'kontern') g = sidiKontern(g, aiSidiKontern(g, lv, rng));
        else if (g.phase === 'play') g = playSidiCard(g, aiSidiCard(g, lv, rng));
        else g = nextSidiHand(g, rng);
      }
      expect(g.phase).toBe('gameOver');
      expect(Math.max(...g.scores)).toBeGreaterThanOrEqual(600);
    }
  });
});
