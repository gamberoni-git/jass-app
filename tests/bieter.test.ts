import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { BieterGame } from '../src/games/bieter/state';
import {
  newBieter, normalizeBieter, placeBid, chooseBieterMode, discard, decideKing, playBieterCard, nextBieterHand, modeFromBottom, minNextBid,
} from '../src/games/bieter/state';
import { aiBid, aiChooseModeAndDiscards, aiKingPlays, aiBieterCard, setBieterBudget, chooseDiscards } from '../src/games/bieter/ai';
import { legalFor } from '../src/games/schieber/state';
import { cardPoints } from '../src/games/schieber/rules';

setBieterBudget({ cardMs: 5, cardSamples: 10, bidSamples: 8, bidMs: 20 });

function toKing(seed: number, king: number): BieterGame {
  let g = newBieter(normalizeBieter({}), mulberry32(seed));
  while (g.phase === 'bid') g = placeBid(g, g.bidTurn === king ? minNextBid(g) : null);
  return g;
}

describe('Bieter', () => {
  it('deals 10 cards each and a 6-card talon', () => {
    const g = newBieter(normalizeBieter({}), mulberry32(1));
    expect(g.hands.map((h) => h.length)).toEqual([10, 10, 10]);
    expect(g.talon.length).toBe(6);
    expect(g.bidTurn).toBe((g.dealer + 1) % 3);
  });

  it('bidding: min bid, steps, passing, König takes the talon', () => {
    let g = newBieter(normalizeBieter({}), mulberry32(2));
    const first = g.bidTurn;
    expect(() => placeBid(g, 495)).toThrow();
    g = placeBid(g, 500);
    expect(minNextBid(g)).toBe(505);
    expect(() => placeBid(g, 502)).toThrow();
    g = placeBid(g, null);
    expect(g.phase).toBe('bid');
    g = placeBid(g, 520);
    const second = g.highBidder!;
    g = placeBid(g, null); // first player passes
    expect(g.phase).toBe('trump');
    expect(g.king).toBe(second);
    expect(g.king).not.toBe(first);
    expect(g.bid).toBe(520);
    expect(g.hands[g.king!].length).toBe(16);
  });

  it('redeals when nobody bids', () => {
    let g = newBieter(normalizeBieter({}), mulberry32(3));
    const dealt = g.hands[0].slice();
    g = placeBid(g, null); g = placeBid(g, null); g = placeBid(g, null);
    expect(g.phase).toBe('bid');
    expect(g.king).toBeNull();
    expect(g.hands[0]).not.toEqual(dealt);
  });

  it('round 1: discards count for the König, 10 tricks, total 157 (or match)', () => {
    for (let s = 1; s <= 10; s++) {
      let g = toKing(s, 1);
      g = chooseBieterMode(g, { kind: 'trump', suit: 'R' });
      const d = chooseDiscards(g.hands[1], g.mode!).discards;
      g = discard(g, d);
      expect(g.hs!.leader).toBe(1);
      expect(g.hands.map((h) => h.length)).toEqual([10, 10, 10]);
      while (g.phase === 'play') g = playBieterCard(g, legalFor(g.hs!)[0]);
      const r = g.results[0];
      expect(g.hs!.tricks.length).toBe(10);
      if (r.match === null) {
        expect(r.tricks[0] + r.tricks[1]).toBe(157);
        expect(r.tricks[0]).toBeGreaterThanOrEqual(d.reduce((a, c) => a + cardPoints(c, g.mode!), 0));
      } else expect(r.tricks[r.match]).toBe(257);
    }
  });

  it('later rounds: 12 cards, bottom card trump, Vorhand leads, declining', () => {
    let g = toKing(5, 0);
    g = discard(chooseBieterMode(g, { kind: 'obenabe' }), chooseDiscards(g.hands[0], { kind: 'obenabe' }).discards);
    while (g.phase === 'play') g = playBieterCard(g, legalFor(g.hs!)[0]);
    const before = g.scores.slice();
    g = nextBieterHand(g, mulberry32(9));
    expect(g.phase).toBe('decline');
    expect(g.hands.map((h) => h.length)).toEqual([12, 12, 12]);
    expect(g.mode).toEqual(modeFromBottom(g.bottomCard!));
    expect(g.hands[g.dealer].some((c) => c.suit === g.bottomCard!.suit && c.rank === g.bottomCard!.rank)).toBe(true);
    const declined = decideKing(g, false);
    expect(declined.scores[0]).toBe(before[0]);
    expect(declined.scores[1] - before[1]).toBeGreaterThanOrEqual(157);
    const played = decideKing(g, true);
    expect(played.hs!.leader).toBe(g.forehand);
    expect(played.hs!.totalTricks).toBe(12);
  });

  it('bottom card: 6 = Undenufe, Ass = Obenabe', () => {
    expect(modeFromBottom({ suit: 'E', rank: 6 })).toEqual({ kind: 'undenufe' });
    expect(modeFromBottom({ suit: 'E', rank: 14 })).toEqual({ kind: 'obenabe' });
    expect(modeFromBottom({ suit: 'R', rank: 9 })).toEqual({ kind: 'trump', suit: 'R' });
  });

  it('full AI games end with a winner at every level', () => {
    for (const lv of [1, 2, 3] as const) {
      const rng = mulberry32(40 + lv);
      let g = newBieter(normalizeBieter({ oppTarget: 400, minBid: 200 }), rng);
      let guard = 0;
      while (g.phase !== 'gameOver' && guard++ < 3000) {
        if (g.phase === 'bid') g = placeBid(g, aiBid(g, lv, rng), rng);
        else if (g.phase === 'trump') { const d = aiChooseModeAndDiscards(g, lv, rng); g = discard(chooseBieterMode(g, d.mode), d.discards); }
        else if (g.phase === 'decline') g = decideKing(g, aiKingPlays(g, lv, rng));
        else if (g.phase === 'play') g = playBieterCard(g, aiBieterCard(g, lv, rng));
        else g = nextBieterHand(g, rng);
      }
      expect(g.phase).toBe('gameOver');
      expect(g.winner === 0 ? g.scores[0] >= g.bid! : g.scores[1] >= 400).toBe(true);
    }
  });
});
