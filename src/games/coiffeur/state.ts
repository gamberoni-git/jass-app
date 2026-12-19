import type { Card } from '../../core/cards';
import { deal } from '../../core/cards';
import type { Mode } from '../schieber/rules';
import { findWeis, hasStoeck, isTrump, teamOf } from '../schieber/rules';
import type { AiLevel, CompletedTrick, HandState, WeisDecl } from '../schieber/state';
import { applyPlay, cloneHandState, handOver, legalFor, matchTeamOf, newHandState, resolveWeis, sortHand } from '../schieber/state';
import { sameCard } from '../../core/cards';

/** Column ids. Fixed suit columns use the internal suit letter. */
export type ColumnId = 'E' | 'R' | 'H' | 'S' | 'obenabe' | 'undenufe' | 'joker1' | 'joker2' | 'slalom' | 'coiffeur';

export interface ColumnDef {
  id: ColumnId;
  mult: number;
  enabled: boolean;
}

export interface CoiffeurConfig {
  columns: ColumnDef[];
  matchBonus: number; // match = 157 + bonus
  konterBonus: number; // 0 = off; defenders get this when they take every trick
  roundTens: boolean; // write points in tens (rounded down), as in the traditional count
  weis: boolean;
  vierBuurNell: boolean;
  aiLevel: [AiLevel, AiLevel, AiLevel];
}

export const DEFAULT_COLUMNS: ColumnDef[] = [
  { id: 'E', mult: 1, enabled: true },
  { id: 'R', mult: 2, enabled: true },
  { id: 'H', mult: 3, enabled: true },
  { id: 'S', mult: 4, enabled: true },
  { id: 'obenabe', mult: 5, enabled: true },
  { id: 'undenufe', mult: 6, enabled: true },
  { id: 'joker1', mult: 7, enabled: true },
  { id: 'joker2', mult: 8, enabled: true },
  { id: 'slalom', mult: 9, enabled: true },
  { id: 'coiffeur', mult: 10, enabled: true },
];

export const DEFAULT_COIFFEUR: CoiffeurConfig = {
  columns: DEFAULT_COLUMNS,
  matchBonus: 100,
  konterBonus: 0,
  roundTens: false,
  weis: false,
  vierBuurNell: true,
  aiLevel: [2, 2, 2],
};

export function normalizeCoiffeur(c: Partial<CoiffeurConfig>): CoiffeurConfig {
  const cols = DEFAULT_COLUMNS.map((d) => ({ ...d, ...(c.columns?.find((x) => x.id === d.id) ?? {}) }));
  return { ...DEFAULT_COIFFEUR, ...c, columns: cols };
}

export function activeColumns(c: CoiffeurConfig): ColumnDef[] {
  return c.columns.filter((x) => x.enabled);
}

/** Which modes a column allows. Joker = any suit, Obenabe or Undenufe. */
export function columnModes(id: ColumnId): Mode[] {
  switch (id) {
    case 'E': case 'R': case 'H': case 'S': return [{ kind: 'trump', suit: id }];
    case 'obenabe': return [{ kind: 'obenabe' }];
    case 'undenufe': return [{ kind: 'undenufe' }];
    case 'slalom': return [{ kind: 'slalom', start: 'obenabe' }, { kind: 'slalom', start: 'undenufe' }];
    case 'coiffeur': return [{ kind: 'coiffeur', start: 'obenabe' }, { kind: 'coiffeur', start: 'undenufe' }];
    default: return [
      { kind: 'trump', suit: 'E' }, { kind: 'trump', suit: 'R' }, { kind: 'trump', suit: 'H' }, { kind: 'trump', suit: 'S' },
      { kind: 'obenabe' }, { kind: 'undenufe' },
    ];
  }
}

export type CPhase = 'announce' | 'play' | 'handEnd' | 'gameOver';

export interface CoiffeurHandResult {
  team: number;
  announcer: number;
  column: ColumnId;
  mode: Mode;
  raw: number; // points before multiplier (after rounding)
  written: number;
  match: boolean;
  konter: boolean;
}

export interface CoiffeurGame {
  config: CoiffeurConfig;
  phase: CPhase;
  handNo: number;
  forehand: number;
  startSeat: number; // first player allowed to announce this hand
  pushes: number;
  oneTeamLeft: boolean;
  announcer: number | null;
  column: ColumnId | null;
  // play context (shared with the Schieber AI)
  hs: HandState | null;
  chooser: number | null;
  dealtHands: Card[][];
  weisDecl: WeisDecl[];
  weisResolved: boolean;
  weisWinnerTeam: number | null;
  stoeckPlayer: number | null;
  stoeckScored: boolean;
  // board
  board: [Partial<Record<ColumnId, number>>, Partial<Record<ColumnId, number>>];
  bonus: [number, number]; // Konter-Match bonuses
  results: CoiffeurHandResult[];
  lastTrick: CompletedTrick | null;
  winner: number | null; // -1 = draw
}

export function openColumns(g: CoiffeurGame, team: number): ColumnDef[] {
  return activeColumns(g.config).filter((c) => g.board[team][c.id] === undefined);
}

export function totals(g: CoiffeurGame): [number, number] {
  const t = (team: number) => Object.values(g.board[team]).reduce((s: number, v) => s + (v ?? 0), 0) + g.bonus[team];
  return [t(0), t(1)];
}

export function newCoiffeur(config: CoiffeurConfig, rng: () => number = Math.random): CoiffeurGame {
  const hands = deal(4, rng);
  const forehand = hands.findIndex((h) => h.some((c) => c.suit === 'S' && c.rank === 7));
  const g: CoiffeurGame = {
    config, phase: 'announce', handNo: 0, forehand, startSeat: forehand, pushes: 0, oneTeamLeft: false,
    announcer: null, column: null, hs: null, chooser: null, dealtHands: hands, weisDecl: [], weisResolved: false,
    weisWinnerTeam: null, stoeckPlayer: null, stoeckScored: false, board: [{}, {}], bonus: [0, 0], results: [],
    lastTrick: null, winner: null,
  };
  return startHand(g, hands, forehand);
}

function startHand(g: CoiffeurGame, hands: Card[][], forehand: number): CoiffeurGame {
  const open0 = openColumns(g, 0).length > 0;
  const open1 = openColumns(g, 1).length > 0;
  const oneTeamLeft = open0 !== open1;
  let startSeat = forehand;
  if (oneTeamLeft) {
    const team = open0 ? 0 : 1;
    if (teamOf(forehand) !== team) startSeat = (forehand + 1) % 4;
  }
  return {
    ...g, phase: 'announce', forehand, startSeat, pushes: 0, oneTeamLeft, announcer: null, column: null, hs: null,
    chooser: null, dealtHands: hands.map((h) => sortHand(h, null)), weisDecl: [], weisResolved: false,
    weisWinnerTeam: null, stoeckPlayer: null, stoeckScored: false, lastTrick: null,
  };
}

export function nextCoiffeurHand(g: CoiffeurGame, rng: () => number = Math.random): CoiffeurGame {
  return startHand({ ...g, handNo: g.handNo + 1 }, deal(4, rng), (g.forehand + 1) % 4);
}

/** Who must announce (or push) now. */
export function coiffeurDecider(g: CoiffeurGame): number {
  if (g.oneTeamLeft) return g.pushes % 2 === 0 ? g.startSeat : (g.startSeat + 2) % 4;
  return (g.startSeat + g.pushes) % 4;
}

export function canPushCoiffeur(g: CoiffeurGame): boolean {
  return g.phase === 'announce' && (g.oneTeamLeft ? g.pushes < 2 : g.pushes < 4);
}

export function pushCoiffeur(g: CoiffeurGame): CoiffeurGame {
  if (!canPushCoiffeur(g)) throw new Error('cannot push');
  return { ...g, pushes: g.pushes + 1 };
}

export function announce(g: CoiffeurGame, column: ColumnId, mode: Mode): CoiffeurGame {
  if (g.phase !== 'announce') throw new Error('not announce phase');
  const p = coiffeurDecider(g);
  const team = teamOf(p);
  if (!openColumns(g, team).some((c) => c.id === column)) throw new Error('column not open');
  if (!columnModes(column).some((m) => JSON.stringify(m) === JSON.stringify(mode))) throw new Error('mode not allowed in column');
  const hs = newHandState(mode, g.dealtHands, p); // the announcer leads
  const weisDecl: WeisDecl[] = g.config.weis
    ? [0, 1, 2, 3].map((pl) => ({ player: pl, weis: findWeis(g.dealtHands[pl], { vierBuurNell: g.config.vierBuurNell }) }))
    : [];
  const sp = g.config.weis ? g.dealtHands.findIndex((h) => hasStoeck(h, mode)) : -1;
  return {
    ...g, phase: 'play', announcer: p, chooser: p, column, hs, weisDecl, stoeckPlayer: sp >= 0 ? sp : null,
    dealtHands: g.dealtHands.map((h) => sortHand(h, mode)),
  };
}

export function columnMult(g: CoiffeurGame, id: ColumnId): number {
  return g.config.columns.find((c) => c.id === id)?.mult ?? 1;
}

export function playCoiffeurCard(g0: CoiffeurGame, card: Card): CoiffeurGame {
  if (g0.phase !== 'play' || !g0.hs) throw new Error('not play phase');
  const g: CoiffeurGame = { ...g0, hs: cloneHandState(g0.hs) };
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
    if (hs.tricks.length === 1 && g.config.weis) {
      const r = resolveWeis(g.weisDecl, hs.mode, g.announcer!);
      g.weisResolved = true;
      g.weisWinnerTeam = r.team;
    }
    if (handOver(hs)) finishHand(g);
  }
  return g;
}

function finishHand(g: CoiffeurGame): void {
  const hs = g.hs!;
  const team = teamOf(g.announcer!);
  const mt = matchTeamOf(hs);
  const konter = mt === 1 - team;
  let raw = hs.points[team];
  if (mt === team) raw += g.config.matchBonus;
  if (g.config.weis) {
    const r = resolveWeis(g.weisDecl, hs.mode, g.announcer!);
    raw += r.points[team];
    if (g.stoeckScored && g.stoeckPlayer !== null && teamOf(g.stoeckPlayer) === team) raw += 20;
  }
  if (konter) raw = 0;
  if (g.config.roundTens) raw = Math.floor(raw / 10);
  const mult = columnMult(g, g.column!);
  const written = raw * mult;
  g.board = [{ ...g.board[0] }, { ...g.board[1] }];
  g.board[team][g.column!] = written;
  if (konter && g.config.konterBonus > 0) {
    g.bonus = [...g.bonus] as [number, number];
    g.bonus[1 - team] += g.config.konterBonus;
  }
  g.results = [...g.results, { team, announcer: g.announcer!, column: g.column!, mode: hs.mode, raw, written, match: mt === team, konter }];
  if (openColumns(g, 0).length === 0 && openColumns(g, 1).length === 0) {
    const [a, b] = totals(g);
    g.phase = 'gameOver';
    g.winner = a === b ? -1 : a > b ? 0 : 1;
  } else g.phase = 'handEnd';
}
