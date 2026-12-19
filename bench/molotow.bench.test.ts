import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { newMolotow, normalizeMolotow, playMolotowCard, nextMolotowHand } from '../src/games/molotow/state';
import { aiMolotowCard, setMolotowBudget } from '../src/games/molotow/ai';
type L = 1 | 2 | 3;
it('molotow duel', () => {
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 3), P = Number(process.env.P ?? 4) as 4;
  setMolotowBudget({ cardMs: Number(process.env.MS ?? 40) });
  let diff = 0, hands = 0;
  for (let s = 1; s <= N; s++) for (let seat = 0; seat < P; seat++) {
    const lv = new Array(P).fill(B) as L[]; lv[seat] = A;
    const rng = mulberry32(900 + s);
    let g = newMolotow(normalizeMolotow({ players: P, rounds: 4, striche: process.env.ST === '1' }), rng);
    while (g.phase !== 'gameOver') g = g.phase === 'handEnd' ? nextMolotowHand(g, rng) : playMolotowCard(g, aiMolotowCard(g, lv[g.hs.turn], rng));
    for (const r of g.results) { hands++; diff += r.total[seat] - (r.total.reduce((a, b) => a + b, 0) - r.total[seat]) / (P - 1); }
  }
  console.log(`P${P} L${A} vs L${B}: L${A} points/hand relative to others ${(diff / hands).toFixed(1)} (lower is better)`);
}, 3000000);
