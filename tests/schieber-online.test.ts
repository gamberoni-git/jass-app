import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, newGame, legalFor } from '../src/games/schieber/state';
import { actorOf, applyAction, redactFor } from '../src/games/schieber/engine';

describe('Schieber online engine', () => {
  it('rejects actions from the wrong seat and illegal cards', () => {
    let g = newGame(DEFAULT_CONFIG);
    const chooser = actorOf(g)!;
    expect(applyAction(g, (chooser + 1) % 4, { type: 'push' })).toBeNull();
    g = applyAction(g, chooser, { type: 'mode', mode: { kind: 'obenabe' } })!.g;
    expect(g.phase).toBe('play');
    const turn = actorOf(g)!;
    const other = (turn + 1) % 4;
    expect(applyAction(g, other, { type: 'play', card: g.hs!.hands[other][0] })).toBeNull();
    const notMine = g.hs!.hands[other][0];
    expect(applyAction(g, turn, { type: 'play', card: notMine })).toBeNull();
    const r = applyAction(g, turn, { type: 'play', card: legalFor(g.hs!)[0] });
    expect(r).not.toBeNull();
    expect(r!.g.hs!.trick.length).toBe(1);
  });

  it('hides other hands, unannounced weis and Stöck', () => {
    let g = newGame({ ...DEFAULT_CONFIG, weis: true });
    g = applyAction(g, actorOf(g)!, { type: 'mode', mode: { kind: 'trump', suit: 'R' } })!.g;
    for (let seat = 0; seat < 4; seat++) {
      const v = redactFor(g, seat);
      expect(v.hs!.hands[seat]).toEqual(g.hs!.hands[seat]);
      for (let o = 0; o < 4; o++) {
        if (o === seat) continue;
        expect(v.hs!.hands[o].length).toBe(g.hs!.hands[o].length);
        expect(JSON.stringify(v.hs!.hands[o])).not.toEqual(JSON.stringify(g.hs!.hands[o]));
        expect(v.weisDecl.find((d) => d.player === o)!.weis).toEqual([]);
      }
      if (g.stoeckPlayer !== null && g.stoeckPlayer !== seat) expect(v.stoeckPlayer).toBeNull();
      // nothing of the full game leaks in the serialized view
      for (let o = 0; o < 4; o++) if (o !== seat) expect(JSON.stringify(v.dealtHands[o])).not.toEqual(JSON.stringify(g.dealtHands[o]));
    }
  });

  it('plays a full game through applyAction only', () => {
    let g = newGame(DEFAULT_CONFIG);
    let steps = 0;
    while (g.phase !== 'gameOver' && steps++ < 5000) {
      if (g.phase === 'handEnd') { g = applyAction(g, 0, { type: 'next' })!.g; continue; }
      const s = actorOf(g)!;
      if (g.phase === 'trump') g = applyAction(g, s, { type: 'mode', mode: { kind: 'obenabe' } })!.g;
      else g = applyAction(g, s, { type: 'play', card: legalFor(g.hs!)[0] })!.g;
    }
    expect(g.phase).toBe('gameOver');
  });
});
