import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newTS, nextTSHand, normalizeTS } from '../src/games/tschausepp/state';
import { aiTSAction, applyAction, setTSBudget } from '../src/games/tschausepp/ai';

it('tschau sepp duel', () => {
  const A = Number(process.env.A ?? 2) as 1 | 2 | 3, B = Number(process.env.B ?? 1) as 1 | 2 | 3, N = Number(process.env.N ?? 200);
  setTSBudget({ ms: Number(process.env.MS ?? 30), samples: Number(process.env.S ?? 60) });
  const rng = mulberry32(42);
  let mine = 0, others = 0, wins = 0, rounds = 0, steps = 0;
  for (let r = 0; r < N; r++) {
    let g = newTS(normalizeTS({ players: 4, loseAt: 100000 }), rng);
    g = { ...g, dealer: r % 4 };
    g = nextTSHand(g, rng);
    let guard = 0;
    while (g.phase !== 'handEnd' && guard++ < 3000) { g = applyAction(g, aiTSAction(g, g.turn === 0 ? A : B, rng), rng); steps++; }
    const res = g.results[0];
    if (!res) continue;
    rounds++;
    mine += res.points[0];
    others += (res.points[1] + res.points[2] + res.points[3]) / 3;
    if (res.winner === 0) wins++;
  }
  console.log(`L${A} vs 3xL${B}: rounds ${rounds}, wins ${wins} (fair ${(rounds / 4).toFixed(0)}), pts/round me ${(mine / rounds).toFixed(1)} others ${(others / rounds).toFixed(1)}, steps/round ${(steps / N).toFixed(0)}`);
}, 600000);
