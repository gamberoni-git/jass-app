/**
 * Coiffeur computer players: column/mode choice and pushing.
 * Card play reuses the Schieber AI (same table rules; the announcer's team plays for its own points).
 */
import type { Card } from '../../core/cards';
import { SUITS, fullDeck, shuffle } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { idx36, teamOf } from '../schieber/rules';
import type { AiLevel } from '../schieber/state';
import { newHandState } from '../schieber/state';
import { rollout, teamDiff, trumpScore } from '../schieber/ai';
import type { ColumnId, CoiffeurGame } from './state';
import { canPushCoiffeur, coiffeurDecider, columnModes, openColumns } from './state';

export type CoiffeurDecision = { type: 'push' } | { type: 'announce'; column: ColumnId; mode: Mode };

/** Calibrated (bot self-play) expected points of the announcing team for a hand-strength score. */
export function expectedFromScore(hand: Card[], m: Mode): number {
  const s = trumpScore(hand, m);
  if (m.kind === 'trump') return 63.9 + 0.75 * s;
  if (m.kind === 'obenabe') return 68.8 + 0.46 * s;
  if (m.kind === 'undenufe') return 68.3 + 0.455 * s;
  if (m.kind === 'coiffeur') return 68.5 + 0.46 * s;
  return 74 + 1.2 * s; // slalom
}

/** Expected points when the column is filled later with some other hand (opportunity cost). */
function futureValue(id: ColumnId): number {
  if (id === 'joker1' || id === 'joker2') return 100;
  if (id === 'slalom' || id === 'coiffeur') return 100;
  return 85;
}

function monteCarloExpected(hand: Card[], seat: number, modes: Mode[], rng: () => number, budgetMs: number, bonus: number): Map<string, number> {
  const mine = new Set(hand.map(idx36));
  const rest = fullDeck().filter((c) => !mine.has(idx36(c)));
  const sum = new Map<string, number>(modes.map((m) => [JSON.stringify(m), 0]));
  const t0 = performance.now();
  let n = 0;
  while (n < 150 && (n < 10 || performance.now() - t0 < budgetMs)) {
    const sh = shuffle(rest, rng);
    let k = 0;
    const hands = [0, 1, 2, 3].map((p) => (p === seat ? hand.slice() : sh.slice(k * 9, (k++ + 1) * 9)));
    for (const m of modes) {
      const h = newHandState(m, hands, seat);
      rollout(h, seat);
      // own points = (diff + total) / 2
      const total = 157 + (h.tricks.every((t) => teamOf(t.winner) === teamOf(seat)) ? bonus : 0);
      const own = (teamDiff(h, teamOf(seat), bonus) + total) / 2;
      const key = JSON.stringify(m);
      sum.set(key, sum.get(key)! + own);
    }
    n++;
  }
  for (const [k, v] of sum) sum.set(k, v / n);
  return sum;
}

export function aiCoiffeurDecision(g: CoiffeurGame, level: AiLevel, rng: () => number = Math.random, budgetMs = 900): CoiffeurDecision {
  const seat = coiffeurDecider(g);
  const hand = g.dealtHands[seat];
  const team = teamOf(seat);
  const open = openColumns(g, team);
  const allModes: Mode[] = [];
  for (const c of open) for (const m of columnModes(c.id)) if (!allModes.some((x) => JSON.stringify(x) === JSON.stringify(m))) allModes.push(m);

  if (level === 1) {
    const fixed = open.filter((c) => c.id.length === 1);
    if (fixed.length) {
      const counts = fixed.map((c) => hand.filter((x) => x.suit === c.id).length);
      const c = fixed[counts.indexOf(Math.max(...counts))];
      return { type: 'announce', column: c.id, mode: columnModes(c.id)[0] };
    }
    const c = open[Math.floor(rng() * open.length)];
    const ms = columnModes(c.id);
    return { type: 'announce', column: c.id, mode: ms[Math.floor(rng() * ms.length)] };
  }

  const exp = level === 3
    ? monteCarloExpected(hand, seat, allModes, rng, budgetMs, g.config.matchBonus)
    : new Map(allModes.map((m) => [JSON.stringify(m), expectedFromScore(hand, m)]));

  let best: { column: ColumnId; mode: Mode; value: number; gain: number } | null = null;
  for (const c of open) {
    for (const m of columnModes(c.id)) {
      const e = exp.get(JSON.stringify(m))!;
      const gain = e - futureValue(c.id);
      const value = gain * c.mult;
      if (!best || value > best.value) best = { column: c.id, mode: m, value, gain };
    }
  }
  // Push when even the best option is clearly below what the column is worth later
  // (only one column left: no choice, so a bad hand is better pushed if allowed).
  const bestRaw = Math.max(...[...exp.values()]);
  if (canPushCoiffeur(g) && bestRaw < 78) return { type: 'push' };
  return { type: 'announce', column: best!.column, mode: best!.mode };
}

export { SUITS };
