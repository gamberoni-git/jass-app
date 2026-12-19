/**
 * Arschlöchle (nach jassverzeichnis.ch/arschloch-jass-kartenspiel).
 * All 36 cards dealt, suits don't matter, Ass highest (option: 6 highest). Lead 1–4 equal cards, the others play the same
 * number of higher cards or pass (always allowed, may re-enter). When all others have passed after the last play, its
 * player wins the trick and leads again. Finishing order = ranks: König, Vizekönig, Bürger…, Vize-Arschloch, Arschloch.
 * Exchange: Arschloch → König 2 highest, König → Arschloch 2 of choice; Vize-Arschloch → Vizekönig 1 highest, back 1.
 * Options: Bombe (4 equal beat everything), Stägele (exactly the next value), Sechs ist die beste.
 */
import type { Card } from '../../core/cards';
import { fullDeck, sameCard, shuffle } from '../../core/cards';
import type { AiLevel } from '../schieber/state';

export interface ArConfig {
  players: 4 | 5 | 6 | 7;
  rounds: number;
  bomb: boolean;
  staegele: boolean;
  sixHigh: boolean;
  aiLevel: AiLevel[]; // seats 1..6
}
export const DEFAULT_AR: ArConfig = { players: 4, rounds: 10, bomb: false, staegele: false, sixHigh: false, aiLevel: [2, 2, 2, 2, 2, 2] };
export function normalizeAr(c: Partial<ArConfig>): ArConfig {
  const v = { ...DEFAULT_AR, ...c };
  const a = Array.isArray(v.aiLevel) ? v.aiLevel.slice() : [];
  while (a.length < 6) a.push(2);
  v.aiLevel = a;
  return v;
}

export type ArPhase = 'exchange' | 'play' | 'handEnd' | 'gameOver';
export interface ArPlay { seat: number; cards: Card[] }
export interface ArEvent { seat: number; text: string; id: number }
export interface ArExchange { giver: number; receiver: number; n: number }

export interface ArGame {
  config: ArConfig;
  phase: ArPhase;
  roundNo: number;
  dealer: number;
  hands: Card[][];
  turn: number;
  pile: ArPlay[]; // plays of the current trick
  passes: number; // consecutive passes since the last play
  out: number[]; // finishing order this round
  prevOrder: number[] | null; // last round's ranking
  exchanges: ArExchange[]; // open choices (König / Vizekönig give back)
  gifts: { from: number; to: number; cards: Card[] }[]; // this round's exchange (for display)
  scores: number[];
  results: number[][]; // finishing orders
  finished: number[]; // final ranking
  played: Card[]; // all cards played this round
  events: ArEvent[];
  evId: number;
}

export const valueOf = (cfg: Pick<ArConfig, 'sixHigh'>, c: Card) => (cfg.sixHigh && c.rank === 6 ? 15 : c.rank);
/** ordered list of values (low → high) */
export const valueOrder = (cfg: Pick<ArConfig, 'sixHigh'>) => (cfg.sixHigh ? [7, 8, 9, 10, 11, 12, 13, 14, 15] : [6, 7, 8, 9, 10, 11, 12, 13, 14]);

export function rankPoints(n: number, pos: number) { return n - 1 - pos; }

export function roleName(n: number, pos: number): string {
  if (pos === 0) return 'König';
  if (pos === n - 1) return 'Arschloch';
  if (pos === 1) return 'Vizekönig';
  if (pos === n - 2) return 'Vize-Arschloch';
  return 'Bürger';
}

export function sortAr(cfg: Pick<ArConfig, 'sixHigh'>, h: Card[]): Card[] {
  return h.slice().sort((a, b) => valueOf(cfg, a) - valueOf(cfg, b) || a.suit.localeCompare(b.suit));
}

export function newAr(config: ArConfig, rng: () => number = Math.random): ArGame {
  return dealAr({
    config, phase: 'play', roundNo: 0, dealer: Math.floor(rng() * config.players), hands: [], turn: 0, pile: [], passes: 0, out: [],
    prevOrder: null, exchanges: [], gifts: [], scores: new Array(config.players).fill(0), results: [], finished: [], played: [], events: [], evId: 0,
  }, rng);
}

function dealAr(g: ArGame, rng: () => number): ArGame {
  const n = g.config.players;
  const d = shuffle(fullDeck(), rng);
  const hands: Card[][] = Array.from({ length: n }, () => []);
  let s = (g.dealer + 1) % n;
  for (const c of d) { hands[s].push(c); s = (s + 1) % n; }
  let ng: ArGame = { ...g, phase: 'play', hands: hands.map((h) => sortAr(g.config, h)), turn: (g.dealer + 1) % n, pile: [], passes: 0, out: [], exchanges: [], gifts: [], played: [] };
  const po = g.prevOrder;
  if (po) {
    const pairs: ArExchange[] = [{ giver: po[0], receiver: po[n - 1], n: 2 }, { giver: po[1], receiver: po[n - 2], n: 1 }];
    const gifts: ArGame['gifts'] = [];
    for (const p of pairs) {
      const top = sortAr(g.config, ng.hands[p.receiver]).slice(-p.n);
      ng = moveCards(ng, p.receiver, p.giver, top);
      gifts.push({ from: p.receiver, to: p.giver, cards: top });
    }
    ng = { ...ng, phase: 'exchange', exchanges: pairs, gifts };
  }
  return ng;
}

function moveCards(g: ArGame, from: number, to: number, cards: Card[]): ArGame {
  const hands = g.hands.map((h, s) => {
    if (s === from) return h.filter((c) => !cards.some((x) => sameCard(x, c)));
    if (s === to) return sortAr(g.config, [...h, ...cards]);
    return h;
  });
  return { ...g, hands };
}

/** The König / Vizekönig gives back cards of his choice. */
export function arGive(g0: ArGame, cards: Card[]): ArGame {
  if (g0.phase !== 'exchange' || !g0.exchanges.length) throw new Error('no exchange');
  const ex = g0.exchanges[0];
  if (cards.length !== ex.n || !cards.every((c) => g0.hands[ex.giver].some((x) => sameCard(x, c)))) throw new Error('bad give');
  let g = moveCards(g0, ex.giver, ex.receiver, cards);
  g = { ...g, exchanges: g.exchanges.slice(1), gifts: [...g.gifts, { from: ex.giver, to: ex.receiver, cards }] };
  if (!g.exchanges.length) g.phase = 'play';
  return g;
}

export const arActor = (g: ArGame) => (g.phase === 'exchange' ? g.exchanges[0].giver : g.turn);
export const lastPlay = (g: ArGame): ArPlay | null => (g.pile.length ? g.pile[g.pile.length - 1] : null);

/** All legal plays for the current player as card groups (one representative per value/count). Pass is separate. */
export function arOptions(g: ArGame): Card[][] {
  if (g.phase !== 'play') return [];
  const cfg = g.config;
  const hand = g.hands[g.turn];
  const byVal = new Map<number, Card[]>();
  for (const c of hand) { const v = valueOf(cfg, c); byVal.set(v, [...(byVal.get(v) ?? []), c]); }
  const top = lastPlay(g);
  const res: Card[][] = [];
  const order = valueOrder(cfg);
  for (const [v, cs] of byVal) {
    if (!top) { for (let k = 1; k <= cs.length; k++) res.push(cs.slice(0, k)); continue; }
    const k = top.cards.length;
    const tv = valueOf(cfg, top.cards[0]);
    const topBomb = cfg.bomb && k === 4;
    if (cfg.bomb && cs.length === 4 && (!topBomb || v > tv)) { res.push(cs.slice()); if (k === 4) continue; }
    if (topBomb) continue;
    if (cs.length < k) continue;
    const ok = cfg.staegele ? order.indexOf(v) === order.indexOf(tv) + 1 : v > tv;
    if (ok) res.push(cs.slice(0, k));
  }
  return res.sort((a, b) => valueOf(cfg, a[0]) - valueOf(cfg, b[0]) || a.length - b.length);
}

export function isLegalPlay(g: ArGame, cards: Card[]): boolean {
  if (!cards.length || !cards.every((c) => g.hands[g.turn].some((x) => sameCard(x, c)))) return false;
  const v = valueOf(g.config, cards[0]);
  if (!cards.every((c) => valueOf(g.config, c) === v)) return false;
  return arOptions(g).some((o) => o.length === cards.length && valueOf(g.config, o[0]) === v);
}

const withCards = (g: ArGame) => Array.from({ length: g.config.players }, (_, s) => s).filter((s) => g.hands[s].length > 0);

function nextWithCards(g: ArGame, from: number): number {
  const n = g.config.players;
  for (let i = 1; i <= n; i++) { const s = (from + i) % n; if (g.hands[s].length > 0) return s; }
  return from;
}

function emit(g: ArGame, seat: number, text: string) { g.evId++; g.events = [...g.events.slice(-20), { seat, text, id: g.evId }]; }

export const canPass = (g: ArGame) => g.phase === 'play' && g.pile.length > 0;

function checkRoundEnd(g: ArGame): ArGame | null {
  const left = withCards(g);
  if (left.length > 1) return null;
  const order = [...g.out, ...left];
  const n = g.config.players;
  const scores = g.scores.map((v, s) => v + rankPoints(n, order.indexOf(s)));
  const results = [...g.results, order];
  if (results.length >= g.config.rounds) {
    const finished = Array.from({ length: n }, (_, s) => s).sort((a, b) => scores[b] - scores[a] || order.indexOf(a) - order.indexOf(b));
    return { ...g, out: order, scores, results, finished, phase: 'gameOver' };
  }
  return { ...g, out: order, scores, results, phase: 'handEnd' };
}

export function arPlay(g0: ArGame, cards: Card[]): ArGame {
  if (g0.phase !== 'play' || !isLegalPlay(g0, cards)) throw new Error('illegal');
  const me = g0.turn;
  const g: ArGame = { ...g0, events: g0.events.slice() };
  g.hands = g.hands.map((h, s) => (s === me ? h.filter((c) => !cards.some((x) => sameCard(x, c))) : h));
  g.pile = [...g.pile, { seat: me, cards }];
  g.played = [...g.played, ...cards];
  g.passes = 0;
  if (g.config.bomb && cards.length === 4) emit(g, me, 'Bombe!');
  if (g.hands[me].length === 0) {
    g.out = [...g.out, me];
    emit(g, me, `${roleName(g.config.players, g.out.length - 1)}!`);
    const end = checkRoundEnd(g);
    if (end) return end;
  }
  return advance(g);
}

export function arPass(g0: ArGame): ArGame {
  if (!canPass(g0)) throw new Error('cannot pass');
  const g: ArGame = { ...g0, events: g0.events.slice(), passes: g0.passes + 1 };
  emit(g, g.turn, 'passe');
  return advance(g);
}

function advance(g: ArGame): ArGame {
  const top = lastPlay(g)!;
  const others = withCards(g).filter((s) => s !== top.seat).length;
  if (g.passes >= others) {
    // trick over: its last player leads (or the next one with cards)
    const leader = g.hands[top.seat].length > 0 ? top.seat : nextWithCards(g, top.seat);
    return { ...g, pile: [], passes: 0, turn: leader, events: g.events };
  }
  return { ...g, turn: nextWithCards(g, g.turn) };
}

export function nextArRound(g: ArGame, rng: () => number = Math.random): ArGame {
  const order = g.out;
  const ass = order[order.length - 1];
  return dealAr({ ...g, roundNo: g.roundNo + 1, dealer: ass, prevOrder: order, events: [] }, rng);
}
