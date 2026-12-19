import type { Card, Suit } from '../../core/cards';
import { SUITS, deal, sameCard } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { bestWeis, compareWeis, findWeis, hasStoeck, isTrump } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState, WeisDecl } from '../schieber/state';
import { applyPlay, cloneHandState, handOver, legalFor, newHandState, sortHand } from '../schieber/state';

export type TrumpRule = 'aufdecken' | 'reihum' | 'zufall';

export interface DiffConfig {
  rounds: number;
  trumpRule: TrumpRule;
  openPredictions: boolean;
  weis: boolean; // weis + Stöck count for the player
  matchBonus: number; // 0 = no bonus
  exactBonus: number; // penalty points subtracted for an exact prediction (0 = off)
  aiLevel: [AiLevel, AiLevel, AiLevel];
}

export const DEFAULT_DIFF: DiffConfig = {
  rounds: 12, trumpRule: 'aufdecken', openPredictions: false, weis: false, matchBonus: 0, exactBonus: 0, aiLevel: [2, 2, 2],
};

export function normalizeDiff(c: Partial<DiffConfig>): DiffConfig {
  return { ...DEFAULT_DIFF, ...c };
}

export type DPhase = 'predict' | 'play' | 'handEnd' | 'gameOver';

export interface DiffHandResult {
  mode: Mode;
  predictions: number[];
  points: number[];
  penalties: number[];
}

export interface DiffGame {
  config: DiffConfig;
  phase: DPhase;
  handNo: number;
  dealer: number;
  forehand: number;
  trumpCard: Card | null; // revealed card (stays in the dealer's hand)
  mode: Mode;
  predictions: (number | null)[];
  predictOrder: number; // how many players have predicted (in order from forehand)
  hs: HandState | null;
  dealtHands: Card[][];
  weisDecl: WeisDecl[];
  weisPlayer: number | null;
  stoeckPlayer: number | null;
  stoeckScored: boolean;
  penalties: number[];
  results: DiffHandResult[];
  lastTrick: CompletedTrick | null;
  winners: number[] | null;
}

function chooseTrump(cfg: DiffConfig, handNo: number, dealerHand: Card[], rng: () => number): { mode: Mode; card: Card | null } {
  if (cfg.trumpRule === 'reihum') {
    const order: Suit[] = ['E', 'R', 'H', 'S'];
    return { mode: { kind: 'trump', suit: order[handNo % 4] }, card: null };
  }
  if (cfg.trumpRule === 'zufall') return { mode: { kind: 'trump', suit: SUITS[Math.floor(rng() * 4)] }, card: null };
  const card = dealerHand[dealerHand.length - 1]; // the last card dealt is turned up
  return { mode: { kind: 'trump', suit: card.suit }, card };
}

export function newDifferenzler(config: DiffConfig, rng: () => number = Math.random): DiffGame {
  const g: DiffGame = {
    config, phase: 'predict', handNo: 0, dealer: Math.floor(rng() * 4), forehand: 0, trumpCard: null,
    mode: { kind: 'trump', suit: 'E' }, predictions: [null, null, null, null], predictOrder: 0, hs: null,
    dealtHands: [], weisDecl: [], weisPlayer: null, stoeckPlayer: null, stoeckScored: false, penalties: [0, 0, 0, 0],
    results: [], lastTrick: null, winners: null,
  };
  return startHand(g, rng);
}

function startHand(g: DiffGame, rng: () => number): DiffGame {
  const hands = deal(4, rng);
  const forehand = (g.dealer + 1) % 4;
  const t = chooseTrump(g.config, g.handNo, hands[g.dealer], rng);
  const weisDecl = g.config.weis ? [0, 1, 2, 3].map((p) => ({ player: p, weis: findWeis(hands[p]) })) : [];
  let weisPlayer: number | null = null;
  if (g.config.weis) {
    let best = null;
    for (let k = 0; k < 4; k++) {
      const p = (forehand + k) % 4;
      const b = bestWeis(weisDecl[p].weis, t.mode);
      if (b && (!best || compareWeis(b, best, t.mode) > 0)) { best = b; weisPlayer = p; }
    }
  }
  const sp = g.config.weis ? hands.findIndex((h) => hasStoeck(h, t.mode)) : -1;
  return {
    ...g, phase: 'predict', forehand, trumpCard: t.card, mode: t.mode, predictions: [null, null, null, null], predictOrder: 0,
    hs: newHandState(t.mode, hands, forehand), dealtHands: hands.map((h) => sortHand(h, t.mode)), weisDecl, weisPlayer,
    stoeckPlayer: sp >= 0 ? sp : null, stoeckScored: false, lastTrick: null,
  };
}

export function nextDiffHand(g: DiffGame, rng: () => number = Math.random): DiffGame {
  return startHand({ ...g, handNo: g.handNo + 1, dealer: (g.dealer + 1) % 4 }, rng);
}

export function predictor(g: DiffGame): number {
  return (g.forehand + g.predictOrder) % 4;
}

export function predict(g: DiffGame, value: number): DiffGame {
  if (g.phase !== 'predict') throw new Error('not predict phase');
  const p = predictor(g);
  const predictions = g.predictions.slice();
  predictions[p] = Math.max(0, Math.min(257, Math.round(value)));
  const predictOrder = g.predictOrder + 1;
  return { ...g, predictions, predictOrder, phase: predictOrder === 4 ? 'play' : 'predict' };
}

/** Points per player so far in this hand (tricks, last trick bonus, match, weis, Stöck). */
export function playerPoints(g: Pick<DiffGame, 'hs' | 'config' | 'weisDecl' | 'weisPlayer' | 'stoeckPlayer' | 'stoeckScored'>): number[] {
  const pts = [0, 0, 0, 0];
  const hs = g.hs;
  if (!hs) return pts;
  for (const t of hs.tricks) pts[t.winner] += t.points;
  if (hs.tricks.length === 9 && g.config.matchBonus > 0) {
    const w = hs.tricks[0].winner;
    if (hs.tricks.every((t) => t.winner === w)) pts[w] += g.config.matchBonus;
  }
  if (g.config.weis) {
    if (g.weisPlayer !== null && hs.tricks.length >= 1) pts[g.weisPlayer] += g.weisDecl[g.weisPlayer].weis.reduce((s, w) => s + w.points, 0);
    if (g.stoeckScored && g.stoeckPlayer !== null) pts[g.stoeckPlayer] += 20;
  }
  return pts;
}

export function playDiffCard(g0: DiffGame, card: Card): DiffGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: DiffGame = { ...g0, hs: cloneHandState(g0.hs) };
  const hs = g.hs!;
  const p = hs.turn;
  if (!legalFor(hs).some((c) => sameCard(c, card))) throw new Error('illegal card');
  const ct = applyPlay(hs, card);
  g.dealtHands = hs.hands.map((h) => h.slice());
  if (g.stoeckPlayer === p && !g.stoeckScored && hs.mode.kind === 'trump' && isTrump(card, hs.mode) && (card.rank === 12 || card.rank === 13)) {
    const other = card.rank === 12 ? 13 : 12;
    if (!hs.hands[p].some((c) => isTrump(c, hs.mode) && c.rank === other)) g.stoeckScored = true;
  }
  if (ct) {
    g.lastTrick = ct;
    if (handOver(hs)) {
      const pts = playerPoints(g);
      const pens = pts.map((v, i) => {
        const d = Math.abs(v - (g.predictions[i] ?? 0));
        return d === 0 && g.config.exactBonus > 0 ? -g.config.exactBonus : d;
      });
      g.penalties = g.penalties.map((v, i) => v + pens[i]);
      g.results = [...g.results, { mode: hs.mode, predictions: g.predictions.map((x) => x ?? 0), points: pts, penalties: pens }];
      if (g.results.length >= g.config.rounds) {
        const min = Math.min(...g.penalties);
        g.winners = [0, 1, 2, 3].filter((i) => g.penalties[i] === min);
        g.phase = 'gameOver';
      } else g.phase = 'handEnd';
    }
  }
  return g;
}
