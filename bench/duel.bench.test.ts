import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newGame, chooseMode, playCard, push, trumpDecider, DEFAULT_CONFIG } from '../src/games/schieber/state';
import { aiChooseCard, aiChooseTrump, setAiBudget } from '../src/games/schieber/ai';

type L = 1 | 2 | 3;
function playHand(levels: [L, L], seed: number): number {
  const rng = mulberry32(seed);
  let g = newGame({ ...DEFAULT_CONFIG, target: 100000 }, rng);
  const arng = mulberry32(seed * 7 + 1);
  while (g.phase === 'trump') {
    const d = aiChooseTrump(g, levels[trumpDecider(g) % 2], arng);
    g = d.type === 'push' ? push(g) : chooseMode(g, d.mode);
  }
  while (g.phase === 'play') g = playCard(g, aiChooseCard(g, levels[g.hs!.turn % 2], arng));
  return g.scores[0] - g.scores[1];
}

const A = Number(process.env.A ?? 2), B = Number(process.env.B ?? 1), N = Number(process.env.N ?? 200);
it(`duel ${A} vs ${B}`, () => {
  setAiBudget({ cardMs: Number(process.env.MS ?? 30), trumpMs: Number(process.env.TMS ?? 60), cardSamples: Number(process.env.S ?? 40) });
  let diff = 0;
  const t0 = Date.now();
  for (let s = 1; s <= N; s++) {
    diff += playHand([A as L, B as L], s);      // A as team 0
    diff -= playHand([B as L, A as L], s);      // same deal, swapped
  }
  console.log(`Level ${A} vs ${B}: avg point advantage per hand for ${A}: ${(diff / (2 * N)).toFixed(1)} (${Date.now() - t0}ms)`);
}, 600000);
