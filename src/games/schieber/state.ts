import type { Card, Suit } from '../../core/cards';
import { SUITS, deal, sameCard } from '../../core/cards';
import type { Mode, ModeKey, Play, PlayMode, Weis } from './rules';
import {
  bestWeis, cardPoints, compareWeis, findWeis, hasStoeck, isTrump, legalCards, modeKey, playMode,
  suitIndex, teamOf, trickWinnerIndex, idx36, availableModes,
} from './rules';

export type AiLevel = 1 | 2 | 3;
export type Multipliers = Record<ModeKey, number>;

export interface SchieberConfig {
  endBy: 'points' | 'rounds';
  target: number; // points to win (endBy = points)
  rounds: number; // number of hands (endBy = rounds)
  multipliers: Multipliers;
  matchBonus: number;
  slalom: boolean;
  misere: boolean;
  weis: boolean;
  vierBuurNell: boolean;
  aiLevel: [AiLevel, AiLevel, AiLevel]; // seats 1,2(partner),3
}

export const MULT_ALL1: Multipliers = {
  'trump-S': 1, 'trump-H': 1, 'trump-R': 1, 'trump-E': 1, obenabe: 1, undenufe: 1, slalom: 1, misere: 1, coiffeur: 1,
};
export const MULT_CLASSIC: Multipliers = {
  'trump-E': 1, 'trump-R': 1, 'trump-H': 2, 'trump-S': 2, obenabe: 3, undenufe: 4, slalom: 4, misere: 4, coiffeur: 4,
};

export const DEFAULT_CONFIG: SchieberConfig = {
  endBy: 'points',
  target: 2500,
  rounds: 12,
  multipliers: MULT_ALL1,
  matchBonus: 100,
  slalom: false,
  misere: false,
  weis: true,
  vierBuurNell: true,
  aiLevel: [2, 2, 2],
};

/** Merge stored/partial config with defaults (handles older saved formats). */
export function normalizeConfig(c: Partial<SchieberConfig> & { multipliers?: unknown }): SchieberConfig {
  const mult = c.multipliers && typeof c.multipliers === 'object' ? { ...MULT_ALL1, ...(c.multipliers as Multipliers) } : MULT_ALL1;
  return { ...DEFAULT_CONFIG, ...c, multipliers: mult } as SchieberConfig;
}

export function multiplier(m: Mode, mult: Multipliers): number {
  const v = mult[modeKey(m)];
  return Number.isFinite(v) && v > 0 ? v : 1;
}

export function configModes(c: SchieberConfig): Mode[] {
  return availableModes({ slalom: c.slalom, misere: c.misere });
}

export function effMode(h: { mode: Mode; tricks: unknown[] }): PlayMode {
  return playMode(h.mode, h.tricks.length);
}

export interface CompletedTrick {
  leader: number;
  plays: Play[];
  winner: number;
  points: number;
}

/** Everything about one hand that is needed to play it out (also used for AI simulation). */
export interface HandState {
  mode: Mode;
  /** number of players (3 or 4) */
  n: number;
  /** team id per seat (Schieber: [0,1,0,1]; Bieter: König 0, others 1; individual games: seat index) */
  teams: number[];
  totalTricks: number;
  hands: Card[][];
  trick: Play[];
  leader: number;
  turn: number;
  tricks: CompletedTrick[];
  points: [number, number];
  played: boolean[]; // by idx36
  /** voids[player][suitIdx]; for trump, 'void' means no trump except possibly the Buur */
  voids: boolean[][];
}

export function newHandState(mode: Mode, hands: Card[][], leader: number, teams?: number[]): HandState {
  const n = hands.length;
  return {
    mode,
    n,
    teams: teams ?? (n === 4 ? [0, 1, 0, 1] : [0, 1, 2].slice(0, n)),
    totalTricks: hands[0].length,
    hands: hands.map((h) => h.slice()),
    trick: [],
    leader,
    turn: leader,
    tricks: [],
    points: [0, 0],
    played: new Array(36).fill(false),
    voids: hands.map(() => [false, false, false, false]),
  };
}

export function cloneHandState(h: HandState): HandState {
  return {
    mode: h.mode,
    n: h.n,
    teams: h.teams,
    totalTricks: h.totalTricks,
    hands: h.hands.map((x) => x.slice()),
    trick: h.trick.slice(),
    leader: h.leader,
    turn: h.turn,
    tricks: h.tricks, // append-only usage in sims: we replace array on push
    points: h.points.slice() as [number, number],
    played: h.played.slice(),
    voids: h.voids.map((v) => v.slice()),
  };
}

/** Apply a card play. Returns completed trick if this play finished one. Mutates. */
export function applyPlay(h: HandState, card: Card): CompletedTrick | null {
  const p = h.turn;
  const hand = h.hands[p];
  const i = hand.findIndex((c) => sameCard(c, card));
  if (i < 0) throw new Error('card not in hand');
  const em = effMode(h);
  // void inference
  if (h.trick.length > 0) {
    const led = h.trick[0].card.suit;
    if (card.suit !== led) {
      const trumpLed = em.kind === 'trump' && led === em.suit;
      const mayHaveFollowed = em.kind === 'trump' && !trumpLed && isTrump(card, em);
      if (!mayHaveFollowed) h.voids[p][suitIndex(led)] = true;
    }
  }
  hand.splice(i, 1);
  h.played[idx36(card)] = true;
  h.trick = [...h.trick, { player: p, card }];
  if (h.trick.length < h.n) {
    h.turn = (p + 1) % h.n;
    return null;
  }
  const wi = trickWinnerIndex(h.trick, em);
  const winner = h.trick[wi].player;
  let pts = h.trick.reduce((s, pl) => s + cardPoints(pl.card, em), 0);
  const last = h.tricks.length === h.totalTricks - 1;
  if (last) pts += 5;
  const ct: CompletedTrick = { leader: h.leader, plays: h.trick, winner, points: pts };
  h.tricks = [...h.tricks, ct];
  h.points[h.teams[winner]] = (h.points[h.teams[winner]] ?? 0) + pts;
  h.trick = [];
  h.leader = winner;
  h.turn = winner;
  return ct;
}

export function handOver(h: HandState): boolean {
  return h.tricks.length === h.totalTricks;
}

export function legalFor(h: HandState): Card[] {
  return legalCards(h.hands[h.turn], h.trick, effMode(h));
}

// ---------------- Full game ----------------

export type Phase = 'trump' | 'slalomStart' | 'play' | 'handEnd' | 'gameOver';

export interface WeisDecl {
  player: number;
  weis: Weis[];
}

export interface HandResult {
  mode: Mode;
  chooser: number;
  pushed: boolean;
  trickPoints: [number, number];
  weisPoints: [number, number];
  stoeckPoints: [number, number];
  match: number | null; // team with match
  total: [number, number]; // multiplied
  multiplier: number;
}

export interface GameEvent {
  text: string;
  player?: number;
}

export interface SchieberGame {
  config: SchieberConfig;
  phase: Phase;
  handNo: number;
  forehand: number; // has the right to choose trump this hand, leads first
  pushed: boolean;
  chooser: number | null;
  hs: HandState | null;
  dealtHands: Card[][];
  weisDecl: WeisDecl[]; // declared on first trick
  weisWinnerTeam: number | null;
  weisResolved: boolean;
  stoeckPlayer: number | null;
  stoeckScored: boolean;
  scores: [number, number];
  handPointsWritten: [number, number]; // multiplied points already written this hand
  results: HandResult[];
  lastTrick: CompletedTrick | null;
  winner: number | null;
  events: GameEvent[];
}

export function newGame(config: SchieberConfig, rng: () => number = Math.random): SchieberGame {
  const hands = deal(4, rng);
  // First hand: owner of Schellen/Ecken 7 has the right to choose.
  const forehand = hands.findIndex((h) => h.some((c) => c.suit === 'S' && c.rank === 7));
  return startHand(
    {
      config, phase: 'trump', handNo: 0, forehand, pushed: false, chooser: null, hs: null,
      dealtHands: hands, weisDecl: [], weisWinnerTeam: null, weisResolved: false,
      stoeckPlayer: null, stoeckScored: false, scores: [0, 0], handPointsWritten: [0, 0],
      results: [], lastTrick: null, winner: null, events: [],
    },
    hands,
    forehand,
  );
}

function startHand(g: SchieberGame, hands: Card[][], forehand: number): SchieberGame {
  return {
    ...g,
    phase: 'trump',
    forehand,
    pushed: false,
    chooser: null,
    hs: null,
    dealtHands: hands.map((h) => sortHand(h, null)),
    weisDecl: [],
    weisWinnerTeam: null,
    weisResolved: false,
    stoeckPlayer: null,
    stoeckScored: false,
    handPointsWritten: [0, 0],
    lastTrick: null,
    events: [],
  };
}

export function nextHand(g: SchieberGame, rng: () => number = Math.random): SchieberGame {
  const hands = deal(4, rng);
  return startHand({ ...g, handNo: g.handNo + 1 }, hands, (g.forehand + 1) % 4);
}

/** Who must decide trump now. */
export function trumpDecider(g: SchieberGame): number {
  return g.pushed ? (g.forehand + 2) % 4 : g.forehand;
}

export function push(g: SchieberGame): SchieberGame {
  if (g.phase !== 'trump' || g.pushed) throw new Error('cannot push');
  return { ...g, pushed: true, events: [...g.events, { text: 'schiebt', player: g.forehand }] };
}

export function chooseMode(g: SchieberGame, mode: Mode): SchieberGame {
  if (g.phase !== 'trump') throw new Error('not trump phase');
  const chooser = trumpDecider(g);
  if (mode.kind === 'slalom' && !mode.start) {
    // The player who leads the first trick (Vorhand) decides whether Obenabe or Undenufe comes first.
    return { ...g, phase: 'slalomStart', chooser, events: [...g.events, { text: 'wählt Slalom', player: chooser }] };
  }
  return beginPlay(g, mode, chooser);
}

export function chooseSlalomStart(g: SchieberGame, start: 'obenabe' | 'undenufe'): SchieberGame {
  if (g.phase !== 'slalomStart') throw new Error('not slalom start phase');
  return beginPlay(g, { kind: 'slalom', start }, g.chooser!);
}

function beginPlay(g: SchieberGame, mode: Mode, chooser: number): SchieberGame {
  const hs = newHandState(mode, g.dealtHands, g.forehand);
  const weisDecl: WeisDecl[] = g.config.weis
    ? [0, 1, 2, 3].map((p) => ({ player: p, weis: findWeis(g.dealtHands[p], { vierBuurNell: g.config.vierBuurNell }) }))
    : [];
  const stoeckPlayer = g.dealtHands.findIndex((h) => hasStoeck(h, mode));
  return {
    ...g,
    phase: 'play',
    chooser,
    hs,
    dealtHands: g.dealtHands.map((h) => sortHand(h, mode)),
    weisDecl,
    stoeckPlayer: stoeckPlayer >= 0 ? stoeckPlayer : null,
    events: [...g.events, { text: `wählt ${modeKey(mode)}`, player: chooser }],
  };
}

function write(g: SchieberGame, team: number, raw: number): void {
  if (g.winner !== null) return;
  const m = multiplier(g.hs!.mode, g.config.multipliers);
  const pts = Math.round(raw * m);
  g.scores = [...g.scores] as [number, number];
  g.scores[team] += pts;
  g.handPointsWritten = [...g.handPointsWritten] as [number, number];
  g.handPointsWritten[team] += pts;
  if (g.config.endBy === 'points' && g.scores[team] >= g.config.target) {
    g.winner = team;
    g.phase = 'gameOver';
  }
}

/** The weis each team effectively scores (only the team with the best single weis). */
export function resolveWeis(decl: WeisDecl[], mode: Mode, forehand: number): { team: number | null; points: [number, number] } {
  let bestTeam: number | null = null;
  let best: Weis | null = null;
  // Iterate in play order from forehand so that ties go to the earlier player.
  for (let k = 0; k < 4; k++) {
    const p = (forehand + k) % 4;
    const d = decl.find((x) => x.player === p);
    if (!d) continue;
    const b = bestWeis(d.weis, mode);
    if (b && (!best || compareWeis(b, best, mode) > 0)) {
      best = b;
      bestTeam = teamOf(p);
    }
  }
  const points: [number, number] = [0, 0];
  if (bestTeam !== null) {
    for (const d of decl) if (teamOf(d.player) === bestTeam) points[bestTeam] += d.weis.reduce((s, w) => s + w.points, 0);
  }
  return { team: bestTeam, points };
}

export function playCard(g0: SchieberGame, card: Card): SchieberGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: SchieberGame = { ...g0, hs: cloneHandState(g0.hs), events: [...g0.events] };
  const hs = g.hs!;
  const p = hs.turn;
  const legal = legalFor(hs);
  if (!legal.some((c) => sameCard(c, card))) throw new Error('illegal card');
  const ct = applyPlay(hs, card);
  g.dealtHands = hs.hands.map((h) => h.slice());

  // Stöck: scored when the second of K/O trump is played.
  if (g.stoeckPlayer === p && !g.stoeckScored && hs.mode.kind === 'trump' && isTrump(card, hs.mode) && (card.rank === 12 || card.rank === 13)) {
    const other = card.rank === 12 ? 13 : 12;
    const stillHas = hs.hands[p].some((c) => isTrump(c, hs.mode) && c.rank === other);
    if (!stillHas) {
      g.stoeckScored = true;
      g.events.push({ text: 'Stöck! (+20)', player: p });
      write(g, teamOf(p), 20);
    }
  }

  if (ct) {
    g.lastTrick = ct;
    // Weis are written after the first trick.
    if (hs.tricks.length === 1 && g.config.weis && !g.weisResolved) {
      const r = resolveWeis(g.weisDecl, hs.mode, g.forehand);
      g.weisResolved = true;
      g.weisWinnerTeam = r.team;
      if (r.team !== null && r.points[r.team] > 0) {
        g.events.push({ text: `Weis: Team ${r.team === 0 ? 'Du/Partner' : 'Gegner'} schreibt ${r.points[r.team]}` });
        write(g, r.team, r.points[r.team]);
      }
    }
    if (handOver(hs) && g.winner === null) {
      const tp = handTrickPoints(hs, g.config.matchBonus);
      const matchTeam = matchTeamOf(hs);
      // Writing order at end of hand: the team that made the last trick first doesn't matter much; write
      // the team with more points first (they "bedanken" first).
      const order = tp[0] >= tp[1] ? [0, 1] : [1, 0];
      for (const t of order) write(g, t, tp[t]);
      const m = multiplier(hs.mode, g.config.multipliers);
      const weisPts = resolveWeis(g.weisDecl, hs.mode, g.forehand).points;
      const stoeckPts: [number, number] = [0, 0];
      if (g.stoeckScored && g.stoeckPlayer !== null) stoeckPts[teamOf(g.stoeckPlayer)] = 20;
      g.results = [
        ...g.results,
        {
          mode: hs.mode, chooser: g.chooser!, pushed: g.pushed, trickPoints: tp,
          weisPoints: g.config.weis ? weisPts : [0, 0], stoeckPoints: stoeckPts, match: hs.mode.kind === 'misere' && matchTeam !== null ? 1 - matchTeam : matchTeam,
          total: g.handPointsWritten, multiplier: m,
        },
      ];
      if (g.winner === null) g.phase = 'handEnd';
      if (g.winner === null && g.config.endBy === 'rounds' && g.results.length >= g.config.rounds) {
        g.phase = 'gameOver';
        g.winner = g.scores[0] === g.scores[1] ? -1 : g.scores[0] > g.scores[1] ? 0 : 1;
      }
    }
  }
  return g;
}

/** Team that took every trick (null if none). */
export function matchTeamOf(hs: HandState): number | null {
  if (hs.tricks.every((t) => hs.teams[t.winner] === 0)) return 0;
  if (hs.tricks.every((t) => hs.teams[t.winner] === 1)) return 1;
  return null;
}

/**
 * Points each team writes for its tricks (before multiplier).
 * Misère: each team writes what the opponents made; taking no trick at all earns the match bonus.
 */
export function handTrickPoints(hs: HandState, matchBonus: number): [number, number] {
  const tp: [number, number] = [hs.points[0], hs.points[1]];
  const mt = matchTeamOf(hs);
  if (mt !== null) tp[mt] += matchBonus;
  if (hs.mode.kind === 'misere') return [tp[1], tp[0]];
  return tp;
}

export function sortHand(hand: Card[], mode: Mode | null): Card[] {
  // Alternate colors: Schellen, Schilten, Rosen, Eicheln ordering by suit; trump first.
  const order = (s: Suit) => (mode && mode.kind === 'trump' && mode.suit === s ? -1 : SUITS.indexOf(s));
  if (mode && mode.kind === 'undenufe') return hand.slice().sort((a, b) => (a.suit !== b.suit ? order(a.suit) - order(b.suit) : a.rank - b.rank));
  return hand.slice().sort((a, b) => {
    if (a.suit !== b.suit) return order(a.suit) - order(b.suit);
    const sa = mode && mode.kind === 'trump' && a.suit === mode.suit ? (a.rank === 11 ? 30 : a.rank === 9 ? 29 : a.rank) : a.rank;
    const sb = mode && mode.kind === 'trump' && b.suit === mode.suit ? (b.rank === 11 ? 30 : b.rank === 9 ? 29 : b.rank) : b.rank;
    return sb - sa;
  });
}
