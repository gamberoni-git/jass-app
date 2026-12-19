import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newAr, nextArRound, normalizeAr } from '../src/games/arschloch/state';
import { aiArAction, applyAr, setArBudget } from '../src/games/arschloch/ai';
import { arActor } from '../src/games/arschloch/state';

it('arschloch duel', () => {
  const A = Number(process.env.A ?? 2) as 1 | 2 | 3, B = Number(process.env.B ?? 1) as 1 | 2 | 3, N = Number(process.env.N ?? 20);
  setArBudget({ ms: Number(process.env.MS ?? 30), samples: Number(process.env.S ?? 60) });
  const rng = mulberry32(7);
  let pts = 0, rounds = 0;
  for (let r = 0; r < N; r++) {
    let g = newAr(normalizeAr({ players: 4, rounds: 10 }), rng);
    let guard = 0;
    while (g.phase !== 'gameOver' && guard++ < 20000) {
      if (g.phase === 'handEnd') { g = nextArRound(g, rng); continue; }
      const a = arActor(g);
      g = applyAr(g, aiArAction(g, a === 0 ? A : B, rng));
    }
    pts += g.scores[0]; rounds += g.results.length;
  }
  console.log(`L${A} vs 3xL${B}: avg rank points/round ${(pts / rounds).toFixed(2)} (fair 1.50)`);
}, 600000);
