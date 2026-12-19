import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newDifferenzler, normalizeDiff, predict, predictor, playDiffCard, nextDiffHand } from '../src/games/differenzler/state';
import { aiPredict, aiDiffCard } from '../src/games/differenzler/ai';
type L = 1 | 2 | 3;
it('diff bench', () => {
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 4), MS = Number(process.env.MS ?? 60);
  const pen: Record<number, number[]> = { [A]: [], [B]: [] };
  for (let s = 1; s <= N; s++) for (const lv of [[A, B, A, B], [B, A, B, A]] as L[][]) {
    const rng = mulberry32(s); let g = newDifferenzler(normalizeDiff({ rounds: 8 }), rng);
    while (g.phase !== 'gameOver') {
      if (g.phase === 'handEnd') { g = nextDiffHand(g, rng); continue; }
      if (g.phase === 'predict') { g = predict(g, aiPredict(g, lv[predictor(g)], rng, MS * 2)); continue; }
      g = playDiffCard(g, aiDiffCard(g, lv[g.hs!.turn], rng, MS));
    }
    for (const r of g.results) r.penalties.forEach((p, i) => pen[lv[i]].push(p));
  }
  for (const k of Object.keys(pen)) console.log(`Differenzler L${k}: avg penalty per hand ${(pen[+k].reduce((a, b) => a + b, 0) / pen[+k].length).toFixed(1)}`);
}, 900000);
