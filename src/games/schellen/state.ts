/**
 * Schellenjass / Herzjass (nach jassverzeichnis.ch/anleitung-schellenjass-herzjass).
 * Obenabe without trump and weis, everybody for himself, follow suit. Every Schelle (French: Herz) taken = 1 point.
 * Turi (all 9 Schellen): the others get +9 each (option: the Turi player −9). Fewest points wins.
 * Strich variant: per round (players−1) strokes, the player with the most Schellen gets none; 7 strokes = out (safe),
 * the last one left loses; a Turi earns all strokes of the round.
 * Hands are played with local indices 0..k-1 (= active[0..k-1]).
 */
import type { Card, Suit } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import { idx36, legalCards } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState } from '../schieber/state';
import { applyPlay, cloneHandState, handOver, newHandState, sortHand } from '../schieber/state';

export interface SchellenConfig {
  players: 3 | 4 | 5;
  endBy: 'rounds' | 'points' | 'striche';
  rounds: number;
  pointLimit: number;
  strokeTarget: number;
  turiMinus: boolean; // Turi = −9 for the player instead of +9 for everybody else
  noSchellenFirstTrick: boolean;
  penalty: Suit; // 'S' Schellen (German cards) or 'R' Herz (French cards)
  aiLevel: AiLevel[]; // seats 1..4
}

export const DEFAULT_SCHELLEN: SchellenConfig = {
  players: 4, endBy: 'rounds', rounds: 8, pointLimit: 30, strokeTarget: 7, turiMinus: false, noSchellenFirstTrick: false, penalty: 'S', aiLevel: [2, 2, 2, 2],
};

export function normalizeSchellen(c: Partial<SchellenConfig>): SchellenConfig {
  const v = { ...DEFAULT_SCHELLEN, ...c };
  const a = Array.isArray(v.aiLevel) ? v.aiLevel.slice() : [];
  while (a.length < 4) a.push(2);
  v.aiLevel = a;
  return v;
}

export const isSchelle = (c: Card, penalty: Suit = 'S') => c.suit === penalty;

export type SPhase = 'play' | 'handEnd' | 'gameOver';

export interface SchellenResult {
  active: number[];
  schellen: number[]; // by seat
  turi: number | null;
  points: number[]; // written points by seat (points modes)
  strokes: number[]; // by seat (strich mode)
}

export interface SchellenGame {
  config: SchellenConfig;
  phase: SPhase;
  handNo: number;
  dealer: number;
  active: number[];
  hs: HandState;
  lastTrick: CompletedTrick | null;
  scores: number[]; // points (fewest wins) or strokes (strich mode)
  finished: number[]; // strich mode: seats out (safe) in order; at game end the full ranking
  results: SchellenResult[];
}

export const seatOf = (g: Pick<SchellenGame, 'active'>, l: number) => g.active[l];
export const aliveSeats = (g: Pick<SchellenGame, 'config' | 'finished'>) =>
  Array.from({ length: g.config.players }, (_, s) => s).filter((s) => !g.finished.includes(s));

export function newSchellen(config: SchellenConfig, rng: () => number = Math.random): SchellenGame {
  return dealSchellen({
    config, phase: 'play', handNo: 0, dealer: Math.floor(rng() * config.players), active: [], hs: null as unknown as HandState, lastTrick: null,
    scores: new Array(config.players).fill(0), finished: [], results: [],
  }, rng);
}

function dealSchellen(g: SchellenGame, rng: () => number): SchellenGame {
  const P = g.config.players;
  const al = aliveSeats(g);
  const active: number[] = [];
  for (let k = 1; k <= P; k++) { const s = (g.dealer + k) % P; if (al.includes(s)) active.push(s); }
  const k = active.length;
  const deck = k === 5 ? fullDeck().filter((c) => !(c.suit === 'H' && c.rank === 7)) : fullDeck();
  const sh = shuffle(deck, rng);
  const per = Math.floor(sh.length / k);
  const hands = active.map((_, i) => sortHand(sh.slice(i * per, (i + 1) * per), { kind: 'obenabe' }));
  const hs = newHandState({ kind: 'obenabe' }, hands, 0, active.map((_, i) => i));
  hs.points = new Array(k).fill(0) as [number, number];
  for (const c of fullDeck()) if (!sh.slice(0, per * k).some((x) => sameCard(x, c))) hs.played[idx36(c)] = true; // not in play
  return { ...g, phase: 'play', active, hs, lastTrick: null };
}

export function nextSchellenHand(g: SchellenGame, rng: () => number = Math.random): SchellenGame {
  const al = aliveSeats(g);
  let d = g.dealer;
  for (let k = 1; k <= g.config.players; k++) { const s = (g.dealer + k) % g.config.players; if (al.includes(s)) { d = s; break; } }
  return dealSchellen({ ...g, handNo: g.handNo + 1, dealer: d }, rng);
}

export function schellenLegal(hs: HandState, cfg: Pick<SchellenConfig, 'noSchellenFirstTrick' | 'penalty'>): Card[] {
  const hand = hs.hands[hs.turn];
  let legal = legalCards(hand, hs.trick, { kind: 'obenabe' });
  if (cfg.noSchellenFirstTrick && hs.tricks.length === 0) {
    const non = legal.filter((c) => !isSchelle(c, cfg.penalty));
    if (non.length) legal = non;
  }
  return legal;
}

/** Schellen taken per local player. */
export function schellenOf(hs: HandState, penalty: Suit = 'S'): number[] {
  const res = new Array(hs.n).fill(0);
  for (const t of hs.tricks) res[t.winner] += t.plays.filter((p) => isSchelle(p.card, penalty)).length;
  return res;
}

/** Points (fewest wins) for a finished round, local order. */
export function roundPoints(counts: number[], turiMinus: boolean): { points: number[]; turi: number | null } {
  const turi = counts.findIndex((c) => c === 9);
  if (turi >= 0) return { points: counts.map((_, i) => (i === turi ? (turiMinus ? -9 : 0) : turiMinus ? 0 : 9)), turi };
  return { points: counts.slice(), turi: null };
}

/** Strokes for a finished round (strich variant), local order: the player(s) with most Schellen get none. */
export function roundStrokes(counts: number[]): number[] {
  const n = counts.length;
  const turi = counts.findIndex((c) => c === 9);
  if (turi >= 0) return counts.map((_, i) => (i === turi ? n - 1 : 0));
  const max = Math.max(...counts);
  return counts.map((c) => (c === max ? 0 : 1));
}

export function playSchellenCard(g0: SchellenGame, card: Card): SchellenGame {
  if (g0.phase !== 'play') throw new Error('not play phase');
  const g: SchellenGame = { ...g0, hs: cloneHandState(g0.hs) };
  const hs = g.hs;
  if (!schellenLegal(hs, g.config).some((c) => sameCard(c, card))) throw new Error('illegal card');
  const ct = applyPlay(hs, card);
  if (!ct) return g;
  g.lastTrick = ct;
  if (!handOver(hs)) return g;
  const counts = schellenOf(hs, g.config.penalty);
  const P = g.config.players;
  const schellen = new Array(P).fill(0);
  const points = new Array(P).fill(0);
  const strokes = new Array(P).fill(0);
  const rp = roundPoints(counts, g.config.turiMinus);
  const rs = roundStrokes(counts);
  g.active.forEach((s, i) => { schellen[s] = counts[i]; points[s] = rp.points[i]; strokes[s] = rs[i]; });
  const strich = g.config.endBy === 'striche';
  const scores = g.scores.map((v, s) => v + (strich ? strokes[s] : points[s]));
  const result: SchellenResult = { active: g.active, schellen, turi: rp.turi === null ? null : g.active[rp.turi], points, strokes };
  const ng: SchellenGame = { ...g, scores, results: [...g.results, result] };
  if (strich) {
    const newly = aliveSeats(ng).filter((s) => scores[s] >= g.config.strokeTarget).sort((a, b) => scores[b] - scores[a]);
    const finished = [...ng.finished, ...newly];
    const left = Array.from({ length: P }, (_, s) => s).filter((s) => !finished.includes(s));
    if (left.length <= 1) return { ...ng, finished: [...finished, ...left], phase: 'gameOver' };
    return { ...ng, finished, phase: 'handEnd' };
  }
  const over = g.config.endBy === 'rounds' ? ng.results.length >= g.config.rounds : scores.some((v) => v >= g.config.pointLimit);
  if (over) {
    const order = Array.from({ length: P }, (_, s) => s).sort((a, b) => scores[a] - scores[b]);
    return { ...ng, finished: order, phase: 'gameOver' };
  }
  return { ...ng, phase: 'handEnd' };
}
