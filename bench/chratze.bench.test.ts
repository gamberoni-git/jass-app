import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { chActor, newCh, nextChRound, normalizeCh } from '../src/games/chratze/state';
import { aiChAction, applyCh, setChBudget } from '../src/games/chratze/ai';

it('chratze duel', () => {
  const A = Number(process.env.A ?? 2) as 1 | 2 | 3, B = Number(process.env.B ?? 1) as 1 | 2 | 3, N = Number(process.env.N ?? 40);
  setChBudget({ ms: Number(process.env.MS ?? 20), samples: Number(process.env.S ?? 80) });
  const rng = mulberry32(5);
  let me = 0, others = 0, rounds = 0, ch = 0, made = 0;
  for (let r = 0; r < N; r++) {
    let g = newCh(normalizeCh({ players: 4, rounds: 15 }), rng);
    let guard = 0;
    while (g.phase !== 'gameOver' && guard++ < 50000) {
      if (g.phase === 'roundEnd') { g = nextChRound(g, rng); continue; }
      g = applyCh(g, aiChAction(g, chActor(g) === 0 ? A : B, rng), rng);
    }
    me += g.marks[0]; others += (g.marks[1] + g.marks[2] + g.marks[3]) / 3; rounds += g.results.length;
    for (const res of g.results) { ch++; if (res.success[res.chratzer]) made++; }
  }
  console.log(`L${A} vs 3xL${B}: marks/round me ${(me / rounds).toFixed(2)} others ${(others / rounds).toFixed(2)}, chratzer made ${(100 * made / ch).toFixed(0)}%`);
}, 600000);
