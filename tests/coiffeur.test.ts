import { describe, it, expect } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { setAiBudget, aiChooseCard } from '../src/games/schieber/ai';
import {
  newCoiffeur, normalizeCoiffeur, coiffeurDecider, canPushCoiffeur, pushCoiffeur, announce, playCoiffeurCard,
  nextCoiffeurHand, openColumns, totals, type CoiffeurGame,
} from '../src/games/coiffeur/state';
import { aiCoiffeurDecision } from '../src/games/coiffeur/ai';

setAiBudget({ cardMs: 5, trumpMs: 20, cardSamples: 10 });

function play(levels: [1 | 2 | 3, 1 | 2 | 3], seed: number, cfg = {}) {
  const rng = mulberry32(seed);
  let g: CoiffeurGame = newCoiffeur(normalizeCoiffeur(cfg), rng);
  let hands = 0;
  while (g.phase !== 'gameOver' && hands < 100) {
    if (g.phase === 'handEnd') { g = nextCoiffeurHand(g, rng); hands++; continue; }
    if (g.phase === 'announce') {
      const d = aiCoiffeurDecision(g, levels[coiffeurDecider(g) % 2], rng, 20);
      g = d.type === 'push' ? pushCoiffeur(g) : announce(g, d.column, d.mode);
      continue;
    }
    g = playCoiffeurCard(g, aiChooseCard(g, levels[g.hs!.turn % 2], rng));
  }
  return g;
}

describe('coiffeur', () => {
  it('pushing goes round the table; im Loch the first must announce', () => {
    let g = newCoiffeur(normalizeCoiffeur({}), mulberry32(1));
    const first = coiffeurDecider(g);
    for (let i = 1; i <= 4; i++) { g = pushCoiffeur(g); expect(coiffeurDecider(g)).toBe((first + i) % 4); }
    expect(coiffeurDecider(g)).toBe(first);
    expect(canPushCoiffeur(g)).toBe(false);
  });
  it('full games end with every column filled (10 columns x 2 teams = 20 hands)', () => {
    for (let s = 1; s <= 4; s++) {
      const g = play([2, 1], s);
      expect(g.phase).toBe('gameOver');
      expect(openColumns(g, 0).length + openColumns(g, 1).length).toBe(0);
      expect(g.results.length).toBe(20);
      const [a, b] = totals(g);
      expect(g.winner).toBe(a === b ? -1 : a > b ? 0 : 1);
    }
  });
  it('announcer leads and only announcing team writes', () => {
    let g = newCoiffeur(normalizeCoiffeur({}), mulberry32(3));
    const p = coiffeurDecider(g);
    g = announce(g, 'obenabe', { kind: 'obenabe' });
    expect(g.hs!.leader).toBe(p);
    const rng = mulberry32(4);
    while (g.phase === 'play') g = playCoiffeurCard(g, aiChooseCard(g, 2, rng));
    const team = p % 2;
    expect(g.board[team].obenabe).toBeDefined();
    expect(g.board[1 - team].obenabe).toBeUndefined();
    expect(g.board[team].obenabe! % 5).toBe(0);
  });
  it('zehner counting and levels 3 run', () => {
    const g = play([3, 2], 7, { roundTens: true, konterBonus: 500 });
    expect(g.phase).toBe('gameOver');
    for (const r of g.results) expect(r.raw).toBeLessThanOrEqual(25 + 10);
  }, 120000);
  it('level 2 beats level 1', () => {
    let diff = 0;
    for (let s = 1; s <= 10; s++) { const a = totals(play([2, 1], s)); const b = totals(play([1, 2], s)); diff += (a[0] - a[1]) - (b[0] - b[1]); }
    expect(diff).toBeGreaterThan(0);
  });
});

describe('coiffeur 5/4 column', () => {
  it('first 5 tricks in start direction, then the other', async () => {
    const { playMode } = await import('../src/games/schieber/rules');
    const m = { kind: 'coiffeur', start: 'undenufe' } as const;
    expect([0, 1, 2, 3, 4].map((t) => playMode(m, t).kind)).toEqual(Array(5).fill('undenufe'));
    expect([5, 6, 7, 8].map((t) => playMode(m, t).kind)).toEqual(Array(4).fill('obenabe'));
  });
});
