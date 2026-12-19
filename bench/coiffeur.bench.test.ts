import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import { setAiBudget, aiChooseCard } from '../src/games/schieber/ai';
import { newCoiffeur, normalizeCoiffeur, coiffeurDecider, pushCoiffeur, announce, playCoiffeurCard, nextCoiffeurHand, totals } from '../src/games/coiffeur/state';
import { aiCoiffeurDecision } from '../src/games/coiffeur/ai';
type L = 1 | 2 | 3;
function play(levels: [L, L], seed: number) {
  const rng = mulberry32(seed); const arng = mulberry32(seed * 31);
  let g = newCoiffeur(normalizeCoiffeur({}), rng);
  while (g.phase !== 'gameOver') {
    if (g.phase === 'handEnd') { g = nextCoiffeurHand(g, rng); continue; }
    if (g.phase === 'announce') { const d = aiCoiffeurDecision(g, levels[coiffeurDecider(g) % 2], arng, Number(process.env.TMS ?? 150)); g = d.type === 'push' ? pushCoiffeur(g) : announce(g, d.column, d.mode); continue; }
    g = playCoiffeurCard(g, aiChooseCard(g, levels[g.hs!.turn % 2], arng));
  }
  const t = totals(g); return t[0] - t[1];
}
it('coiffeur duel', () => {
  setAiBudget({ cardMs: Number(process.env.MS ?? 40), cardSamples: 40 });
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 6);
  let d = 0; const t0 = Date.now();
  for (let s = 1; s <= N; s++) d += play([A, B], s) - play([B, A], s);
  console.log(`Coiffeur L${A} vs L${B}: avg total diff per game ${(d / (2 * N)).toFixed(0)} (${Date.now() - t0}ms)`);
}, 900000);
