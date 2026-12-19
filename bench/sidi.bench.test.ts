import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { SidiGame } from '../src/games/sidi/state';
import { newSidi, normalizeSidi, sidiBid, sidiKontern, playSidiCard, nextSidiHand } from '../src/games/sidi/state';
import { aiSidiBid, aiSidiKontern, aiSidiCard, setSidiBudget } from '../src/games/sidi/ai';
type L = 1 | 2 | 3;
export function runSidi(lv: L[], rng: () => number, hands = 8): SidiGame {
  let g = newSidi(normalizeSidi({ target: 100000 }), rng);
  while (g.results.length < hands) {
    if (g.phase === 'bid') g = sidiBid(g, aiSidiBid(g, lv[g.bidTurn], rng), rng);
    else if (g.phase === 'kontern') g = sidiKontern(g, aiSidiKontern(g, lv[g.declarer!], rng));
    else if (g.phase === 'play') g = playSidiCard(g, aiSidiCard(g, lv[g.hs!.turn], rng));
    else g = nextSidiHand(g, rng);
  }
  return g;
}
it('sidi duel', () => {
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L, N = Number(process.env.N ?? 6);
  setSidiBudget({ cardMs: Number(process.env.MS ?? 60), bidMs: 300 });
  let diff = 0, hands = 0, made = 0, contracts = 0, bidSum = 0, dbl = 0;
  for (let s = 1; s <= N; s++) for (const swap of [false, true]) {
    const lv: L[] = swap ? [B, A, B, A] : [A, B, A, B];
    const g = runSidi(lv, mulberry32(s));
    const aTeam = swap ? 1 : 0;
    diff += g.scores[aTeam] - g.scores[1 - aTeam];
    hands += g.results.length;
    for (const r of g.results) { contracts++; if (r.made) made++; bidSum += r.bid; if (r.factor > 1) dbl++; }
  }
  console.log(`L${A} vs L${B}: ${(diff / hands).toFixed(1)} pts/hand for L${A}; made ${made}/${contracts}, avg bid ${(bidSum / contracts).toFixed(0)}, doubled ${dbl}`);
}, 3000000);
