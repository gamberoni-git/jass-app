/**
 * Molotow (nach jassverzeichnis.ch/molotow-jass): every player for himself, fewest points wins.
 * Each round starts as Obenabe. The first player who cannot follow suit plays a card whose suit becomes
 * trump from the next trick on. Undertrumping is allowed when void in the led suit.
 * Weis and Stöck count as minus points, Tischweis (a weis formed by the cards of one trick) as plus points
 * for the trick winner.
 */
import type { Card, Suit } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { findWeis, idx36, legalCards } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState } from '../schieber/state';
import { applyPlay, cloneHandState, effMode, handOver, newHandState, sortHand } from '../schieber/state';

export interface MolotowConfig {
  players: 3 | 4 | 5 | 6;
  rounds: number;
  weis: 'alle' | 'nurStoeck';
  tischweis: boolean;
  tens: boolean; // write only tens (52 -> 5)
  vierBuurNell: boolean;
  striche: boolean; // Strich-Molotow: strokes instead of points (most strokes wins)
  aiLevel: AiLevel[]; // seats 1..5
}

export const DEFAULT_MOLOTOW: MolotowConfig = { players: 4, rounds: 8, weis: 'alle', tischweis: true, tens: false, vierBuurNell: true, striche: false, aiLevel: [2, 2, 2, 2, 2] };

export function normalizeMolotow(c: Partial<MolotowConfig>): MolotowConfig {
  const v = { ...DEFAULT_MOLOTOW, ...c };
  const a = Array.isArray(v.aiLevel) ? v.aiLevel.slice() : [];
  while (a.length < 5) a.push(2);
  v.aiLevel = a;
  return v;
}

export function molotowDeck(players: number): Card[] {
  const d = fullDeck();
  return players === 5 ? d.filter((c) => !(c.suit === 'E' && c.rank === 7)) : d;
}

export type MPhase = 'play' | 'handEnd' | 'gameOver';

export interface MolotowResult {
  trump: Suit | null;
  tricks: number[];
  tischweis: number[];
  weis: number[]; // minus (positive numbers)
  stoeck: number[]; // minus
  total: number[]; // written
}

export interface MolotowGame {
  config: MolotowConfig;
  phase: MPhase;
  handNo: number;
  dealer: number;
  hs: HandState;
  weis: number[]; // weis points per player this round (minus)
  weisText: string[][];
  stoeckPlayer: number | null; // holds both K and O of trump when trump was set
  trumpSetter: number | null;
  lastTrick: CompletedTrick | null;
  scores: number[];
  results: MolotowResult[];
  winners: number[] | null;
}

export function newMolotow(config: MolotowConfig, rng: () => number = Math.random): MolotowGame {
  const P = config.players;
  return dealMolotow({
    config, phase: 'play', handNo: 0, dealer: Math.floor(rng() * P), hs: null as unknown as HandState, weis: [], weisText: [], stoeckPlayer: null,
    trumpSetter: null, lastTrick: null, scores: new Array(P).fill(0), results: [], winners: null,
  }, rng);
}

function dealMolotow(g: MolotowGame, rng: () => number): MolotowGame {
  const P = g.config.players;
  const deck = shuffle(molotowDeck(P), rng);
  const per = deck.length / P;
  const hands = Array.from({ length: P }, (_, p) => sortHand(deck.slice(p * per, (p + 1) * per), { kind: 'obenabe' }));
  const hs = newHandState({ kind: 'obenabe' }, hands, (g.dealer + 1) % P, hands.map((_, i) => i));
  hs.points = new Array(P).fill(0) as [number, number];
  if (P === 5) hs.played[idx36({ suit: 'E', rank: 7 })] = true; // the removed card is out of play
  const weisList = hands.map((h) => findWeis(h, { vierBuurNell: g.config.vierBuurNell }));
  const weis = weisList.map((ws) => (g.config.weis === 'alle' ? ws.reduce((s, w) => s + w.points, 0) : 0));
  return {
    ...g, phase: 'play', hs, weis, weisText: weisList.map((ws) => (g.config.weis === 'alle' ? ws.map((w) => `${w.points}`) : [])),
    stoeckPlayer: null, trumpSetter: null, lastTrick: null,
  };
}

export function nextMolotowHand(g: MolotowGame, rng: () => number = Math.random): MolotowGame {
  return dealMolotow({ ...g, handNo: g.handNo + 1, dealer: (g.dealer + 1) % g.config.players }, rng);
}

export function trumpOf(hs: HandState): Suit | null {
  return hs.mode.kind === 'trump' ? hs.mode.suit : null;
}

/** Legal cards: follow suit (trumping allowed); when void, anything (undertrumping allowed). */
export function molotowLegal(hs: HandState): Card[] {
  const hand = hs.hands[hs.turn];
  if (hs.trick.length === 0) return hand.slice();
  const led = hs.trick[0].card.suit;
  if (!hand.some((c) => c.suit === led)) return hand.slice();
  return legalCards(hand, hs.trick, effMode(hs));
}

/** Who set the trump in a trick played without trump (first player not following suit), or null. */
function trumpSetterIn(t: CompletedTrick): { player: number; suit: Suit } | null {
  const led = t.plays[0].card.suit;
  const p = t.plays.find((x) => x.card.suit !== led);
  return p ? { player: p.player, suit: p.card.suit } : null;
}

/**
 * Apply a play with the Molotow trump rule. Mutates hs. Returns the completed trick if any, and who set trump.
 * Used by the game and by AI simulations.
 */
export function molotowApply(hs: HandState, card: Card): { trick: CompletedTrick | null; setter: number | null } {
  const ct = applyPlay(hs, card);
  if (ct && hs.mode.kind === 'obenabe') {
    const s = trumpSetterIn(ct);
    if (s) { hs.mode = { kind: 'trump', suit: s.suit }; return { trick: ct, setter: s.player }; }
  }
  return { trick: ct, setter: null };
}

/** Points of the cards in tricks that form a weis (Tischweis), per player. */
export function tischweisOf(hs: HandState, vierBuurNell: boolean): number[] {
  const res = new Array(hs.n).fill(0);
  for (const t of hs.tricks) {
    const ws = findWeis(t.plays.map((p) => p.card), { vierBuurNell });
    res[t.winner] += ws.reduce((s, w) => s + w.points, 0);
  }
  return res;
}

export function trickPointsOf(hs: HandState): number[] {
  return hs.teams.map((t) => hs.points[t] ?? 0);
}

/** Raw points per player for the round (tricks + Tischweis − Weis − Stöck). */
export function roundPoints(g: Pick<MolotowGame, 'hs' | 'config' | 'weis' | 'stoeckPlayer'>): { tricks: number[]; tisch: number[]; stoeck: number[]; raw: number[] } {
  const tricks = trickPointsOf(g.hs);
  const tisch = g.config.tischweis ? tischweisOf(g.hs, g.config.vierBuurNell) : tricks.map(() => 0);
  const stoeck = tricks.map((_, i) => (g.stoeckPlayer === i ? 20 : 0));
  const raw = tricks.map((t, i) => t + tisch[i] - g.weis[i] - stoeck[i]);
  return { tricks, tisch, stoeck, raw };
}

/**
 * Strich-Molotow (jassverzeichnis, corrected reading): the two lowest (3 players: the lowest) get a stroke each;
 * over 100 points: everybody else gets a stroke; all tricks (Match): 3 strokes for that player.
 * A tie that straddles the stroke places gets nothing (three tied lowest: nobody). Weis don't count.
 */
export function strokesFor(points: number[], matchPlayer: number | null): number[] {
  const n = points.length;
  if (matchPlayer !== null) return points.map((_, i) => (i === matchPlayer ? 3 : 0));
  const over = points.findIndex((v) => v > 100);
  if (over >= 0) return points.map((_, i) => (i === over ? 0 : 1));
  let slots = n >= 4 ? 2 : 1;
  const res = new Array(n).fill(0);
  const vals = [...new Set(points)].sort((a, b) => a - b);
  for (const v of vals) {
    const grp = points.map((p, i) => (p === v ? i : -1)).filter((i) => i >= 0);
    if (grp.length > slots) break;
    for (const i of grp) res[i] = 1;
    slots -= grp.length;
    if (!slots) break;
  }
  return res;
}

export function matchPlayerOf(hs: HandState): number | null {
  const w = hs.tricks[0]?.winner;
  return hs.tricks.length && hs.tricks.every((t) => t.winner === w) ? w : null;
}

export function playMolotowCard(g0: MolotowGame, card: Card): MolotowGame {
  if (g0.phase !== 'play') throw new Error('not play phase');
  const g: MolotowGame = { ...g0, hs: cloneHandState(g0.hs) };
  const hs = g.hs;
  if (!molotowLegal(hs).some((c) => sameCard(c, card))) throw new Error('illegal card');
  const { trick, setter } = molotowApply(hs, card);
  if (setter !== null) {
    g.trumpSetter = setter;
    const t = trumpOf(hs)!;
    // Stöck only if both cards are still in hand after trump has been set
    const holder = hs.hands.findIndex((h) => h.some((c) => c.suit === t && c.rank === 12) && h.some((c) => c.suit === t && c.rank === 13));
    g.stoeckPlayer = holder >= 0 ? holder : null;
  }
  if (trick) {
    g.lastTrick = trick;
    if (handOver(hs)) {
      const r = roundPoints(g);
      const total = g.config.striche ? strokesFor(r.tricks, matchPlayerOf(hs)) : r.raw.map((v) => (g.config.tens ? Math.trunc(v / 10) : v));
      const scores = g.scores.map((s, i) => s + total[i]);
      const result: MolotowResult = { trump: trumpOf(hs), tricks: r.tricks, tischweis: r.tisch, weis: g.weis, stoeck: r.stoeck, total };
      const results = [...g.results, result];
      if (results.length >= g.config.rounds) {
        const best = g.config.striche ? Math.max(...scores) : Math.min(...scores);
        return { ...g, scores, results, phase: 'gameOver', winners: scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0) };
      }
      return { ...g, scores, results, phase: 'handEnd' };
    }
  }
  return g;
}

export function modeOf(g: MolotowGame): Mode {
  return g.hs.mode;
}
