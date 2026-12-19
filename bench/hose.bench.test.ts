import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { hoseActor, newHose, nextHoseRound, normalizeHose } from '../src/games/hoseabe/state';
import { aiHoseAction, applyHose, setHoseBudget } from '../src/games/hoseabe/ai';

it('hose duel', () => {
  const A = Number(process.env.A ?? 2) as 1 | 2 | 3, B = Number(process.env.B ?? 1) as 1 | 2 | 3, N = Number(process.env.N ?? 100);
  setHoseBudget({ ms: Number(process.env.MS ?? 20), samples: Number(process.env.S ?? 60) });
  const rng = mulberry32(11);
  let paid = 0, other = 0, rounds = 0, wins = 0;
  for (let r = 0; r < N; r++) {
    let g = newHose(normalizeHose({ players: 4 }), rng);
    let guard = 0;
    while (g.phase !== 'gameOver' && guard++ < 5000) {
      if (g.phase === 'roundEnd') {
        const res = g.results[g.results.length - 1];
        rounds++; paid += res.pay[0]; other += (res.pay[1] + res.pay[2] + res.pay[3]) / 3;
        g = nextHoseRound(g, rng); continue;
      }
      g = applyHose(g, aiHoseAction(g, hoseActor(g) === 0 ? A : B, rng));
    }
    if (g.finished[0] === 0) wins++;
    if (process.env.V) console.log(g.finished.join(","), g.lives.join(","), g.results.length);
  }
  console.log(`L${A} vs 3xL${B}: games ${N}, wins ${wins} (fair ${N / 4}), paid/round me ${(paid / rounds).toFixed(3)} others ${(other / rounds).toFixed(3)}`);
}, 600000);
