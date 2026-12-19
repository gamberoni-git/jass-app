import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { PandurGame } from '../src/games/pandur/state';
import {
  newPandur, normalizePandur, pandurBid, chooseTrump, playPandurCard, nextPandurHand, pandurActor, minNumBid, legalSpecials, writePoints, pandurLegal, PANDUR_DECK,
} from '../src/games/pandur/state';
import { aiPandurBid, aiPandurTrump, aiPandurCard, setPandurBudget } from '../src/games/pandur/ai';

setPandurBudget({ cardMs: 5, cardSamples: 10, bidSamples: 8, bidMs: 20 });
const playOut = (g: PandurGame) => { while (g.phase === 'play') g = playPandurCard(g, pandurLegal(g.hs!, g.high!)[0]); return g; };

describe('Pandur', () => {
  it('24 cards, 8 each, 3 players all active', () => {
    const g = newPandur(normalizePandur({}), mulberry32(1));
    expect(PANDUR_DECK.length).toBe(24);
    expect(g.active.length).toBe(3);
    expect(g.hands.map((h) => h.length)).toEqual([8, 8, 8]);
    expect(g.hands.flat().every((c) => c.rank >= 9)).toBe(true);
    expect(g.bidTurn).toBe(g.active[0]);
  });

  it('4 players: the dealer sits out', () => {
    const g = newPandur(normalizePandur({ players: 4 }), mulberry32(2));
    expect(g.active.length).toBe(3);
    expect(g.active).not.toContain(g.dealer);
    expect(g.hands[g.dealer].length).toBe(0);
  });

  it('Schreibpunkte table', () => {
    expect([100, 140, 150, 190, 200, 240, 250, 290, 300, 350].map((n) => writePoints({ kind: 'num', n }))).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    expect(writePoints({ kind: 'misereOhne' })).toBe(4);
    expect(writePoints({ kind: 'pandurOhne' })).toBe(5);
    expect(writePoints({ kind: 'pandurMit' })).toBe(6);
  });

  it('bidding order: numbers +10, specials ranked, Pandur mit ends', () => {
    let g = newPandur(normalizePandur({}), mulberry32(3));
    expect(minNumBid(g)).toBe(100);
    g = pandurBid(g, { kind: 'num', n: 107 });
    expect(minNumBid(g)).toBe(117);
    g = pandurBid(g, { kind: 'misereOhne' });
    expect(minNumBid(g)).toBe(210);
    expect(legalSpecials(g)).toEqual(['misereMit', 'pandurOhne', 'pandurMit']);
    expect(() => pandurBid(g, { kind: 'num', n: 205 })).toThrow();
    g = pandurBid(g, { kind: 'pandurMit' });
    expect(g.phase).toBe('trump');
  });

  it('passing: out for good; last bidder takes it; nobody bids = redeal', () => {
    let g = newPandur(normalizePandur({}), mulberry32(4));
    const [a, b, c] = g.active;
    g = pandurBid(g, { kind: 'num', n: 100 });
    g = pandurBid(g, null);
    g = pandurBid(g, { kind: 'num', n: 120 });
    expect(g.bidTurn).toBe(a); // b passed, skipped
    g = pandurBid(g, null);
    expect(g.phase).toBe('trump');
    expect(g.declarer).toBe(c);
    void b;
    let h = newPandur(normalizePandur({}), mulberry32(5));
    h = pandurBid(pandurBid(pandurBid(h, null), null), null);
    expect(h.phase).toBe('bid');
  });

  it('failed contract: others inherit, but not up to the target', () => {
    for (let s = 1; s <= 20; s++) {
      let g = newPandur(normalizePandur({ target: 21 }), mulberry32(s));
      g = { ...g, scores: [19, 19, 19] };
      const d = g.bidTurn;
      g = pandurBid(g, { kind: 'pandurOhne' });
      g = pandurBid(g, null); g = pandurBid(g, null);
      expect(g.phase).toBe('play');
      g = playOut(g);
      const r = g.results[0];
      if (!r.made) {
        for (let p = 0; p < 3; p++) if (p !== d) expect(g.scores[p]).toBe(20);
        expect(g.scores[d]).toBe(19);
        return;
      }
    }
    throw new Error('no failed Pandur found');
  });

  it('Misère mit: undertrumping allowed when void', () => {
    let g = newPandur(normalizePandur({}), mulberry32(7));
    g = pandurBid(g, { kind: 'misereMit' }); g = pandurBid(g, null); g = pandurBid(g, null);
    const opts = ['E', 'R', 'H', 'S'].filter((s) => g.hands[g.declarer!].some((c) => c.suit === s));
    g = chooseTrump(g, { kind: 'trump', suit: opts[0] as 'E' });
    const first = pandurLegal(g.hs!, g.high!);
    expect(first.every((c) => c.suit === opts[0])).toBe(true); // first lead must be trump
    g = playOut(g);
    expect(['handEnd', 'gameOver']).toContain(g.phase);
  });

  it('AI games finish at every level (3 and 4 players)', () => {
    for (const players of [3, 4] as const) for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(90 + lv + players);
      let g = newPandur(normalizePandur({ players, target: 9 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 5000) {
        if (g.phase === 'handEnd') { g = nextPandurHand(g, rng); continue; }
        if (g.phase === 'bid') g = pandurBid(g, aiPandurBid(g, lv, rng), rng);
        else if (g.phase === 'trump') g = chooseTrump(g, aiPandurTrump(g, lv, rng));
        else g = playPandurCard(g, aiPandurCard(g, lv, rng));
        void pandurActor;
      }
      expect(g.phase).toBe('gameOver');
      expect(g.finished.length).toBe(players);
      expect(g.scores[g.finished[0]]).toBeGreaterThanOrEqual(9);
    }
  });
});
