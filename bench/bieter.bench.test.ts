import { it } from 'vitest';
import { mulberry32 } from '../src/core/cards';
import type { BieterGame } from '../src/games/bieter/state';
import { newBieter, normalizeBieter, placeBid, chooseBieterMode, discard, decideKing, playBieterCard, nextBieterHand } from '../src/games/bieter/state';
import { aiBid, aiChooseModeAndDiscards, aiKingPlays, aiBieterCard, setBieterBudget } from '../src/games/bieter/ai';
type L = 1 | 2 | 3;

export function runGame(lv: L[], rng: () => number, cfg = normalizeBieter({})): BieterGame {
  let g = newBieter(cfg, rng);
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 5000) {
    switch (g.phase) {
      case 'bid': g = placeBid(g, aiBid(g, lv[g.bidTurn], rng), rng); break;
      case 'trump': { const d = aiChooseModeAndDiscards(g, lv[g.king!], rng); g = discard(chooseBieterMode(g, d.mode), d.discards); break; }
      case 'decline': g = decideKing(g, aiKingPlays(g, lv[g.king!], rng)); break;
      case 'play': g = playBieterCard(g, aiBieterCard(g, lv[g.hs!.turn], rng)); break;
      case 'handEnd': g = nextBieterHand(g, rng); break;
      default: throw new Error('phase ' + g.phase);
    }
  }
  return g;
}

it('bieter calibration', () => {
  const N = Number(process.env.N ?? 20);
  const L = Number(process.env.L ?? 2) as L;
  setBieterBudget({ cardMs: Number(process.env.MS ?? 40), bidMs: 200 });
  let r1k = 0, r1o = 0, n1 = 0, rk = 0, ro = 0, nr = 0, kingWins = 0, bids = 0, rounds = 0, declines = 0;
  for (let s = 1; s <= N; s++) {
    const g = runGame([L, L, L], mulberry32(s), normalizeBieter({ weis: (process.env.W ?? 'jede') as 'jede' }));
    for (const r of g.results) {
      if (r.handNo === 0) { r1k += r.total[0]; r1o += r.total[1]; n1++; }
      else { rk += r.total[0]; ro += r.total[1]; nr++; if (r.declined) declines++; }
    }
    // a game-ending round is cut short; we use all rounds anyway (totals are full round totals)
    if (g.winner === 0) kingWins++;
    bids += g.bid!; rounds += g.results.length;
  }
  console.log(`L${L}: R1 king ${(r1k / n1).toFixed(1)} opp ${(r1o / n1).toFixed(1)} | later king ${(rk / nr).toFixed(1)} opp ${(ro / nr).toFixed(1)} | king wins ${kingWins}/${N} avg bid ${(bids / N).toFixed(0)} rounds ${(rounds / N).toFixed(1)} declines ${declines}`);
}, 900000);

it('bieter duel', () => {
  if (!process.env.DUEL) return;
  const N = Number(process.env.N ?? 10);
  const A = Number(process.env.A ?? 3) as L, B = Number(process.env.B ?? 2) as L;
  setBieterBudget({ cardMs: Number(process.env.MS ?? 60), bidMs: 300 });
  let wa = 0, wb = 0, games = 0;
  for (let s = 1; s <= N; s++) for (let seat = 0; seat < 3; s === s && seat++) {
    const won = (lv: L[]) => { const g = runGame(lv, mulberry32(1000 + s)); return g.winner === (g.king === seat ? 0 : 1); };
    const lvA = [B, B, B]; lvA[seat] = A;
    if (won(lvA)) wa++;
    if (won([B, B, B])) wb++;
    games++;
  }
  console.log(`seat with L${A}: ${wa}/${games} wins, same seat with L${B}: ${wb}/${games}`);
}, 3000000);
