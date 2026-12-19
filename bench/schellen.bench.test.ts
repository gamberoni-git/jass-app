import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newSchellen, normalizeSchellen, playSchellenCard, nextSchellenHand } from '../src/games/schellen/state';
import { aiSchellenCard, setSchellenBudget } from '../src/games/schellen/ai';
type L = 1 | 2 | 3;
it('schellen duel', () => {
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 3);
  setSchellenBudget({ cardMs: Number(process.env.MS ?? 40) });
  let diff = 0, hands = 0;
  for (let s = 1; s <= N; s++) for (let seat = 0; seat < 4; seat++) {
    const lv: L[] = [B, B, B, B]; lv[seat] = A;
    const rng = mulberry32(300 + s);
    let g = newSchellen(normalizeSchellen({ rounds: 4 }), rng);
    while (g.phase !== 'gameOver') g = g.phase === 'handEnd' ? nextSchellenHand(g, rng) : playSchellenCard(g, aiSchellenCard(g, lv[g.active[g.hs.turn]], rng));
    for (const r of g.results) { hands++; diff += r.points[seat] - (r.points.reduce((a, b) => a + b, 0) - r.points[seat]) / 3; }
  }
  console.log(`L${A} vs L${B}: Schellen/round relative ${(diff / hands).toFixed(2)} (lower is better)`);
}, 3000000);
