import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { PandurGame, PandurConfig } from '../src/games/pandur/state';
import { newPandur, normalizePandur, pandurBid, chooseTrump, playPandurCard, nextPandurHand, pandurActor } from '../src/games/pandur/state';
import { aiPandurBid, aiPandurTrump, aiPandurCard, setPandurBudget } from '../src/games/pandur/ai';
type L = 1 | 2 | 3;
export function runPandur(lv: L[], rng: () => number, cfg: Partial<PandurConfig> = {}): PandurGame {
  let g = newPandur(normalizePandur(cfg), rng);
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 20000) {
    if (g.phase === 'handEnd') { g = nextPandurHand(g, rng); continue; }
    const a = pandurActor(g)!;
    if (g.phase === 'bid') g = pandurBid(g, aiPandurBid(g, lv[a], rng), rng);
    else if (g.phase === 'trump') g = chooseTrump(g, aiPandurTrump(g, lv[a], rng));
    else g = playPandurCard(g, aiPandurCard(g, lv[a], rng));
  }
  return g;
}
it('pandur duel', () => {
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 6);
  setPandurBudget({ cardMs: Number(process.env.MS ?? 40), bidMs: 200, bidSamples: 40 });
  let firstA = 0, games = 0, made = 0, hands = 0, spec = 0, ptsA = 0;
  for (let s = 1; s <= N; s++) for (let seat = 0; seat < 3; seat++) {
    const lv: L[] = [B, B, B]; lv[seat] = A;
    const g = runPandur(lv, mulberry32(500 + s), { elimination: false });
    if (g.finished[0] === seat) firstA++;
    ptsA += g.scores[seat] - (g.scores.reduce((a, b) => a + b, 0) - g.scores[seat]) / 2;
    games++;
    for (const r of g.results) { hands++; if (r.made) made++; if (r.bid.kind !== 'num') spec++; }
  }
  console.log(`L${A} among L${B}: first ${firstA}/${games} (fair ${(games / 3).toFixed(1)}), score diff ${(ptsA / games).toFixed(1)}; made ${made}/${hands}, specials ${spec}`);
}, 3000000);
