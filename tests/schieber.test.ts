import { describe, it, expect } from 'vitest';
import type { Card } from '../src/core/cards';
import { mulberry32, fullDeck } from '../src/core/cards';
import { legalCards, cardPoints, findWeis, trickWinnerIndex, compareWeis, type Mode } from '../src/games/schieber/rules';
import { chooseSlalomStart, newGame, chooseMode, playCard, push, trumpDecider, nextHand, DEFAULT_CONFIG } from '../src/games/schieber/state';
import { aiChooseCard, aiChooseTrump, aiChooseSlalomStart, setAiBudget } from '../src/games/schieber/ai';

const c = (suit: Card['suit'], rank: Card['rank']): Card => ({ suit, rank });
const TR: Mode = { kind: 'trump', suit: 'R' };

describe('rules', () => {
  it('total points 152 in every mode', () => {
    for (const m of [TR, { kind: 'obenabe' } as Mode, { kind: 'undenufe' } as Mode]) {
      expect(fullDeck().reduce((s, x) => s + cardPoints(x, m), 0)).toBe(152);
    }
  });
  it('must follow suit', () => {
    const hand = [c('S', 6), c('E', 14), c('R', 7)];
    const l = legalCards(hand, [{ player: 0, card: c('S', 10) }], TR);
    expect(l).toEqual([c('S', 6), c('R', 7)]); // follow or trump
  });
  it('no undertrumping', () => {
    const hand = [c('E', 14), c('R', 7), c('R', 11)];
    const trick = [{ player: 0, card: c('S', 10) }, { player: 1, card: c('R', 9) }];
    const l = legalCards(hand, trick, TR);
    expect(l).toContainEqual(c('E', 14));
    expect(l).toContainEqual(c('R', 11));
    expect(l).not.toContainEqual(c('R', 7));
  });
  it('undertrump allowed with only trumps', () => {
    const hand = [c('R', 7), c('R', 8)];
    const trick = [{ player: 0, card: c('S', 10) }, { player: 1, card: c('R', 9) }];
    expect(legalCards(hand, trick, TR).length).toBe(2);
  });
  it('Buur need not be played', () => {
    const hand = [c('R', 11), c('S', 6)];
    expect(legalCards(hand, [{ player: 0, card: c('R', 6) }], TR).length).toBe(2);
  });
  it('trick winner: Buur beats Nell, trump beats ace', () => {
    const t = [{ player: 0, card: c('S', 14) }, { player: 1, card: c('R', 9) }, { player: 2, card: c('R', 11) }, { player: 3, card: c('S', 13) }];
    expect(trickWinnerIndex(t, TR)).toBe(2);
  });
  it('undenufe: 6 wins', () => {
    const t = [{ player: 0, card: c('S', 8) }, { player: 1, card: c('S', 6) }, { player: 2, card: c('E', 6) }];
    expect(trickWinnerIndex(t, { kind: 'undenufe' })).toBe(1);
  });
  it('weis detection', () => {
    const w = findWeis([c('S', 6), c('S', 7), c('S', 8), c('S', 9), c('E', 11), c('R', 11), c('H', 11), c('S', 11), c('E', 14)]);
    expect(w.map((x) => x.points).sort()).toEqual([200, 50]);
  });
});

function playGame(levels: [1 | 2 | 3, 1 | 2 | 3], seed: number, target = 1000) {
  // levels[0] = team 0 (seats 0,2), levels[1] = team 1 (seats 1,3)
  const rng = mulberry32(seed);
  let g = newGame({ ...DEFAULT_CONFIG, target }, rng);
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 5000) {
    if (g.phase === 'handEnd') { g = nextHand(g, rng); continue; }
    if (g.phase === 'trump') {
      const lvl = levels[trumpDecider(g) % 2];
      const d = aiChooseTrump(g, lvl, rng);
      g = d.type === 'push' ? push(g) : chooseMode(g, d.mode);
      continue;
    }
    const lvl = levels[g.hs!.turn % 2];
    g = playCard(g, aiChooseCard(g, lvl, rng));
  }
  return g;
}

describe('full games', () => {
  it('plays complete games without errors', () => {
    for (let s = 1; s <= 5; s++) {
      const g = playGame([2, 1], s);
      expect(g.phase).toBe('gameOver');
      for (const r of g.results) {
        expect(r.trickPoints[0] + r.trickPoints[1]).toBe(r.match !== null ? 257 : 157);
      }
    }
  });
});

describe('options', () => {
  const run = (cfg: Partial<typeof DEFAULT_CONFIG>, seed: number, lv: 1 | 2 | 3 = 2) => {
    const rng = mulberry32(seed);
    let g = newGame({ ...DEFAULT_CONFIG, ...cfg }, rng);
    let guard = 0;
    while (g.phase !== 'gameOver' && guard++ < 5000) {
      if (g.phase === 'handEnd') { g = nextHand(g, rng); continue; }
      if (g.phase === 'trump') { const d = aiChooseTrump(g, lv, rng); g = d.type === 'push' ? push(g) : chooseMode(g, d.mode); continue; }
      if (g.phase === 'slalomStart') { g = chooseSlalomStart(g, aiChooseSlalomStart(g, lv, rng)); continue; }
      g = playCard(g, aiChooseCard(g, lv, rng));
    }
    return g;
  };
  it('rounds mode ends after N hands', () => {
    const g = run({ endBy: 'rounds', rounds: 3, target: 10 }, 3);
    expect(g.results.length).toBe(3);
  });
  it('custom match bonus and slalom/misere play through', () => {
    for (let s = 1; s <= 8; s++) {
      const g = run({ slalom: true, misere: true, matchBonus: 50, target: 1500 }, s);
      expect(g.phase).toBe('gameOver');
      for (const r of g.results) expect(r.trickPoints[0] + r.trickPoints[1]).toBe(r.match !== null ? 207 : 157);
    }
  });
  it('forced slalom and misere hands', () => {
    for (const mode of [{ kind: 'slalom', start: 'undenufe' }, { kind: 'misere' }] as Mode[]) {
      const rng = mulberry32(9);
      let g = chooseMode(newGame({ ...DEFAULT_CONFIG, slalom: true, misere: true }, rng), mode);
      while (g.phase === 'play') g = playCard(g, aiChooseCard(g, 3, rng));
      const r = g.results[0];
      expect(r.trickPoints[0] + r.trickPoints[1]).toBeGreaterThanOrEqual(157);
    }
  }, 20000); // two full hands with the Monte-Carlo AI (level 3): ~3 s locally, slower on CI runners
  it('custom multiplier applied', () => {
    const rng = mulberry32(4);
    let g = chooseMode(newGame({ ...DEFAULT_CONFIG, weis: false, multipliers: { ...DEFAULT_CONFIG.multipliers, obenabe: 3 } }, rng), { kind: 'obenabe' });
    while (g.phase === 'play') g = playCard(g, aiChooseCard(g, 2, rng));
    expect(g.scores[0] + g.scores[1]).toBe(3 * (g.results[0].trickPoints[0] + g.results[0].trickPoints[1]));
  });
});

describe('weis tie-breaks', () => {
  const ob = { kind: 'obenabe' } as Mode;
  const un = { kind: 'undenufe' } as Mode;
  const w = (cards: Card[]) => findWeis(cards)[0];
  it('Fünfblatt beats vier Könige', () => {
    const f = w([c('S', 6), c('S', 7), c('S', 8), c('S', 9), c('S', 10)]);
    const v = w([c('S', 13), c('H', 13), c('R', 13), c('E', 13)]);
    expect(compareWeis(f, v, ob)).toBeGreaterThan(0);
  });
  it('higher Dreiblatt wins, in Undenufe the lower one', () => {
    const hi = w([c('S', 12), c('S', 13), c('S', 14)]);
    const lo = w([c('H', 6), c('H', 7), c('H', 8)]);
    expect(compareWeis(hi, lo, ob)).toBeGreaterThan(0);
    expect(compareWeis(hi, lo, un)).toBeLessThan(0);
  });
  it('trump Weis wins full tie', () => {
    const a = w([c('R', 6), c('R', 7), c('R', 8)]);
    const b = w([c('S', 6), c('S', 7), c('S', 8)]);
    expect(compareWeis(a, b, TR)).toBeGreaterThan(0);
    expect(compareWeis(a, b, ob)).toBe(0);
  });
});

describe('slalom start', () => {
  it('Vorhand chooses direction; first trick follows it', () => {
    setAiBudget({ trumpMs: 50, cardMs: 20 });
    const rng = mulberry32(11);
    let g = newGame({ ...DEFAULT_CONFIG, slalom: true }, rng);
    g = chooseMode(g, { kind: 'slalom' });
    expect(g.phase).toBe('slalomStart');
    for (const lv of [1, 2, 3] as const) expect(['obenabe', 'undenufe']).toContain(aiChooseSlalomStart(g, lv, rng));
    g = chooseSlalomStart(g, 'undenufe');
    expect(g.hs!.mode).toEqual({ kind: 'slalom', start: 'undenufe' });
    while (g.phase === 'play' && g.hs!.tricks.length < 1) g = playCard(g, aiChooseCard(g, 2, rng));
    const t = g.hs!.tricks[0];
    const led = t.plays[0].card.suit;
    const lowest = Math.min(...t.plays.filter((p) => p.card.suit === led).map((p) => p.card.rank));
    expect(t.plays.find((p) => p.player === t.winner)!.card.rank).toBe(lowest);
  });
});
