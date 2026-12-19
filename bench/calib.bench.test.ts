import { it } from 'vitest';
import { deal, mulberry32 } from '../src/core/cards';
import { BASE_MODES, type Mode } from '../src/games/schieber/rules';
import { newHandState } from '../src/games/schieber/state';
import { rollout, trumpScore, teamDiff } from '../src/games/schieber/ai';

it('calibrate', () => {
  const rng = mulberry32(5);
  const fam = (m: Mode) => (m.kind === 'trump' ? 'trump' : m.kind);
  const data: Record<string, [number, number][]> = {};
  const best: number[] = [];
  for (let n = 0; n < 3000; n++) {
    const hands = deal(4, rng);
    let b = -1;
    for (const m of [...BASE_MODES, { kind: 'slalom', start: 'obenabe' } as Mode]) {
      const h = newHandState(m, hands, 0);
      rollout(h, 0);
      const pts = (teamDiff(h, 0, 100) + 157 + (h.tricks.every(t=>t.winner%2===0)?100:0) + (h.tricks.every(t=>t.winner%2===1)?100:0)) / 2;
      const f = fam(m); (data[f] ??= []).push([trumpScore(hands[0], m), pts]);
      if (m.kind !== 'slalom') b = Math.max(b, pts);
    }
    best.push(b);
  }
  for (const [f, d] of Object.entries(data)) {
    const n = d.length, mx = d.reduce((s, x) => s + x[0], 0) / n, my = d.reduce((s, x) => s + x[1], 0) / n;
    const b = d.reduce((s, x) => s + (x[0] - mx) * (x[1] - my), 0) / d.reduce((s, x) => s + (x[0] - mx) ** 2, 0);
    const a = my - b * mx;
    const res = Math.sqrt(d.reduce((s, x) => s + (x[1] - a - b * x[0]) ** 2, 0) / n);
    console.log(f, 'meanPts', my.toFixed(1), 'a', a.toFixed(1), 'b', b.toFixed(3), 'rmse', res.toFixed(1));
  }
  console.log('mean best-of-6 (oracle)', (best.reduce((s, x) => s + x, 0) / best.length).toFixed(1));
}, 600000);
