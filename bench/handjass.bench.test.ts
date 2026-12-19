import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { HandjassGame, HandjassConfig } from '../src/games/handjass/state';
import { newHandjass, normalizeHandjass, decideSwap, decideDrop, playHandjassCard, nextHandjassHand, handjassActor } from '../src/games/handjass/state';
import { aiDrop, aiSwap, aiHandjassCard, setHandjassBudget } from '../src/games/handjass/ai';
type L = 1 | 2 | 3;
export function runHandjass(lv: L[], rng: () => number, cfg: Partial<HandjassConfig> = {}): HandjassGame {
  let g = newHandjass(normalizeHandjass(cfg), rng);
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 20000) {
    if (g.phase === 'handEnd') { g = nextHandjassHand(g, rng); continue; }
    const a = handjassActor(g)!;
    if (g.phase === 'swap') g = decideSwap(g, aiSwap());
    else if (g.phase === 'drop') g = decideDrop(g, aiDrop(g, lv[a], rng));
    else g = playHandjassCard(g, aiHandjassCard(g, lv[a], rng));
  }
  return g;
}
it('handjass duel', () => {
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 4);
  setHandjassBudget({ cardMs: Number(process.env.MS ?? 40), dropMs: 150, dropSamples: 30 });
  let strokeA = 0, strokeB = 0, hands = 0, drops = 0, games = 0, notLastA = 0;
  for (let s = 1; s <= N; s++) for (let seat = 0; seat < 4; seat++) {
    const lv: L[] = [B, B, B, B]; lv[seat] = A;
    const g = runHandjass(lv, mulberry32(700 + s), { target: 5 });
    games++;
    if (g.finished[3] !== seat) notLastA++;
    for (const r of g.results) {
      hands++;
      strokeA += r.strokes[seat];
      strokeB += (r.strokes.reduce((a, b) => a + b, 0) - r.strokes[seat]) / 3;
      drops += 4 - r.playing.length;
    }
  }
  console.log(`L${A} vs 3×L${B}: strokes/hand ${(strokeA / hands).toFixed(3)} vs ${(strokeB / hands).toFixed(3)}; not loser ${notLastA}/${games} (fair ${(games * 0.75).toFixed(0)}); drops/hand ${(drops / hands).toFixed(2)}`);
}, 3000000);
