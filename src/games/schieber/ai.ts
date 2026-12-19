/**
 * Schieber computer players.
 * Level 1 (Anfänger): greedy, no card memory.
 * Level 2 (Fortgeschritten): heuristics with card memory, void tracking, partner play (schmieren).
 * Level 3 (Profi): Monte-Carlo (determinized sampling of hidden cards consistent with everything
 *   observed: played cards, voids, revealed weis) + rollouts with the level-2 policy.
 * No level ever reads another player's hand: the AI works on a sanitized view.
 */
import type { Card } from '../../core/cards';
import { SUITS, RANKS, fullDeck, sameCard, shuffle } from '../../core/cards';
import type { Mode } from './rules';
import {
  beats, cardPoints, findWeis, isTrump, legalCards, rankStrength, suitIndex, teamOf,
  trickWinnerIndex, idx36,
} from './rules';
import type { HandState, SchieberGame, AiLevel, WeisDecl } from './state';
import { applyPlay, cloneHandState, handOver, newHandState, resolveWeis, trumpDecider, multiplier, effMode, handTrickPoints, configModes } from './state';

export interface AiView {
  seat: number;
  hs: HandState; // other hands are EMPTY arrays
  handSizes: number[];
  known: Card[][]; // cards known to be in other players' hands (revealed weis, not yet played)
  chooser: number;
  matchBonus: number;
  /** unknown cards that are in nobody's hand (e.g. Bieter discards) */
  dead?: number;
}

/** What the card-play AI needs from a running game (Schieber, Coiffeur, …). */
export interface PlayContext {
  hs: HandState | null;
  chooser: number | null;
  weisResolved: boolean;
  weisWinnerTeam: number | null;
  weisDecl: WeisDecl[];
  config: { matchBonus: number };
}

export function makeView(g: PlayContext, seat: number): AiView {
  const hs = cloneHandState(g.hs!);
  const handSizes = hs.hands.map((h) => h.length);
  hs.hands = hs.hands.map((h, p) => (p === seat ? h.slice() : []));
  const known: Card[][] = hs.hands.map(() => []);
  if (g.weisResolved && g.weisWinnerTeam !== null) {
    for (const d of g.weisDecl) {
      if (d.player === seat || hs.teams[d.player] !== g.weisWinnerTeam) continue;
      for (const w of d.weis) for (const c of w.cards) {
        if (!hs.played[idx36(c)] && !known[d.player].some((k) => sameCard(k, c))) known[d.player].push(c);
      }
    }
  }
  return { seat, hs, handSizes, known, chooser: g.chooser!, matchBonus: g.config.matchBonus };
}

// ---------------------------------------------------------------- helpers

function outsideCards(hs: HandState, seat: number): Card[] {
  const mine = new Set(hs.hands[seat].map(idx36));
  return fullDeck().filter((c) => !hs.played[idx36(c)] && !mine.has(idx36(c)));
}

/** Is card c the highest remaining card of its suit (from seat's perspective)? */
function isBock(c: Card, hs: HandState, outside: Card[]): boolean {
  const s = rankStrength(c, effMode(hs));
  return !outside.some((o) => o.suit === c.suit && rankStrength(o, effMode(hs)) > s);
}

function cardsAfter(hs: HandState): number[] {
  const res: number[] = [];
  for (let k = hs.trick.length + 1; k < hs.n; k++) res.push((hs.leader + k) % hs.n);
  return res;
}

/** Could any of the given players beat `card` (currently winning) given what is outside? */
function canBeBeaten(card: Card, hs: HandState, outside: Card[], players: number[], seat: number): boolean {
  const opps = players.filter((p) => hs.teams[p] !== hs.teams[seat]);
  if (opps.length === 0) return false;
  const led = hs.trick.length ? hs.trick[0].card.suit : card.suit;
  for (const p of opps) {
    const v = hs.voids[p];
    for (const o of outside) {
      if (!beats(o, card, led, effMode(hs))) continue;
      // can p hold o?
      if (v[suitIndex(o.suit)] && !(isTrump(o, effMode(hs)) && o.rank === 11)) continue;
      // trumping in requires being void in led suit; if p not known void in led suit, they may still have it
      if (isTrump(o, effMode(hs)) && o.suit !== led && !v[suitIndex(led)]) {
        // p might be void but we don't know: assume possible only if few led-suit cards remain outside
        const ledOutside = outside.filter((x) => x.suit === led).length;
        if (ledOutside > 2) continue;
      }
      return true;
    }
  }
  return false;
}

function sumPoints(cards: Card[], m: Mode): number {
  return cards.reduce((s, c) => s + cardPoints(c, m), 0);
}

// ---------------------------------------------------------------- misère

/** Misère: avoid taking tricks (and points). */
function misereCard(hs: HandState, seat: number): Card {
  const m = effMode(hs);
  const legal = legalCards(hs.hands[seat], hs.trick, m);
  if (legal.length === 1) return legal[0];
  const byStrength = (a: Card, b: Card) => rankStrength(a, m) - rankStrength(b, m);
  if (hs.trick.length === 0) {
    // lead the lowest card of the suit where we hold the most low cards
    return legal.slice().sort(byStrength)[0];
  }
  const wi = trickWinnerIndex(hs.trick, m);
  const cur = hs.trick[wi].card;
  const led = hs.trick[0].card.suit;
  const losers = legal.filter((c) => !beats(c, cur, led, m));
  if (losers.length) {
    // throw away the highest card that still loses (get rid of danger cards)
    return losers.sort((a, b) => byStrength(b, a) || cardPoints(b, m) - cardPoints(a, m))[0];
  }
  // forced to win: if last, win with highest; else with lowest hoping someone overtakes
  if (hs.trick.length === 3) return legal.slice().sort((a, b) => byStrength(b, a))[0];
  return legal.slice().sort(byStrength)[0];
}

// ---------------------------------------------------------------- level 1

export function level1Card(hs: HandState, seat: number, rng: () => number): Card {
  if (hs.mode.kind === 'misere' && rng() < 0.6) return misereCard(hs, seat);
  const legal = legalCards(hs.hands[seat], hs.trick, effMode(hs));
  if (legal.length === 1) return legal[0];
  if (hs.trick.length === 0) return legal[Math.floor(rng() * legal.length)];
  const wi = trickWinnerIndex(hs.trick, effMode(hs));
  const cur = hs.trick[wi].card;
  const led = hs.trick[0].card.suit;
  const winners = legal.filter((c) => beats(c, cur, led, effMode(hs)));
  if (hs.teams[hs.trick[wi].player] !== hs.teams[seat] && winners.length && rng() < 0.8) {
    return winners.sort((a, b) => rankStrength(b, effMode(hs)) - rankStrength(a, effMode(hs)))[0];
  }
  return legal.slice().sort((a, b) => cardPoints(a, effMode(hs)) - cardPoints(b, effMode(hs)) || rankStrength(a, effMode(hs)) - rankStrength(b, effMode(hs)))[0];
}

// ---------------------------------------------------------------- level 2

export function heuristicCard(hs: HandState, seat: number, chooser: number): Card {
  const m = effMode(hs);
  if (hs.mode.kind === 'misere') return misereCard(hs, seat);
  const hand = hs.hands[seat];
  const legal = legalCards(hand, hs.trick, m);
  if (legal.length === 1) return legal[0];
  const outside = outsideCards(hs, seat);
  const ourTeam = hs.teams[seat];
  const partners = Array.from({ length: hs.n }, (_, p) => p).filter((p) => p !== seat && hs.teams[p] === ourTeam);
  const partner = partners.length ? partners[0] : -1;
  const oppsAll = Array.from({ length: hs.n }, (_, p) => p).filter((p) => hs.teams[p] !== ourTeam);
  const outsideTrumps = m.kind === 'trump' ? outside.filter((c) => c.suit === m.suit) : [];
  const oppVoidTrump = m.kind === 'trump' && oppsAll.every((p) => hs.voids[p][suitIndex(m.suit)]);

  const keepValue = (c: Card) => {
    let v = cardPoints(c, m) + rankStrength(c, m) * 0.3;
    if (isTrump(c, m)) v += 25;
    if (isBock(c, hs, outside)) v += 12;
    // keep protection for a 10/König in a short suit
    return v;
  };
  const lowest = (cs: Card[]) => cs.slice().sort((a, b) => keepValue(a) - keepValue(b))[0];

  // ---------- lead
  if (hs.trick.length === 0) {
    if (m.kind === 'trump') {
      const myTrumps = legal.filter((c) => isTrump(c, m));
      if (chooser >= 0 && hs.teams[chooser] === ourTeam && myTrumps.length && outsideTrumps.length && !oppVoidTrump) {
        const bockTrump = myTrumps.filter((c) => isBock(c, hs, outside));
        if (bockTrump.length) return bockTrump.sort((a, b) => rankStrength(b, m) - rankStrength(a, m))[0];
        if (seat === chooser && myTrumps.length >= 2) {
          return myTrumps.sort((a, b) => cardPoints(a, m) - cardPoints(b, m) || rankStrength(a, m) - rankStrength(b, m))[0];
        }
      }
    }
    const opps = oppsAll;
    const safeSuit = (c: Card) =>
      m.kind !== 'trump' || isTrump(c, m) || outsideTrumps.length === 0 || !opps.some((p) => hs.voids[p][suitIndex(c.suit)] && !hs.voids[p][suitIndex(m.suit)]);
    const bocks = legal.filter((c) => !isTrump(c, m) && isBock(c, hs, outside) && safeSuit(c));
    if (bocks.length) {
      // play bocks with points first; in Obenabe/Undenufe keep going with long suits
      return bocks.sort((a, b) => cardPoints(b, m) - cardPoints(a, m) || rankStrength(b, m) - rankStrength(a, m))[0];
    }
    // lead toward partner: suit where partner is void (and has trumps) -> partner can trump
    if (m.kind === 'trump' && partner >= 0 && !hs.voids[partner][suitIndex(m.suit)]) {
      const toPartner = legal.filter((c) => !isTrump(c, m) && hs.voids[partner][suitIndex(c.suit)] && cardPoints(c, m) < 10);
      if (toPartner.length) return lowest(toPartner);
    }
    const nonTrump = legal.filter((c) => !isTrump(c, m));
    return lowest(nonTrump.length ? nonTrump : legal);
  }

  // ---------- follow
  const wi = trickWinnerIndex(hs.trick, m);
  const winPlay = hs.trick[wi];
  const led = hs.trick[0].card.suit;
  const after = cardsAfter(hs);
  const last = after.length === 0;
  const trickPts = sumPoints(hs.trick.map((p) => p.card), m);
  const partnerWinning = hs.teams[winPlay.player] === ourTeam;

  if (partnerWinning) {
    const partnerSafe = last || !canBeBeaten(winPlay.card, hs, outside, after, seat);
    if (partnerSafe) {
      // schmieren: give points, but not trumps and prefer non-bock cards
      const cands = legal.filter((c) => !isTrump(c, m));
      const pool = cands.length ? cands : legal;
      return pool.slice().sort((a, b) => {
        const va = cardPoints(a, m) - (isBock(a, hs, outside) && cardPoints(a, m) >= 10 ? 6 : 0);
        const vb = cardPoints(b, m) - (isBock(b, hs, outside) && cardPoints(b, m) >= 10 ? 6 : 0);
        return vb - va || rankStrength(a, m) - rankStrength(b, m);
      })[0];
    }
    // partner may be beaten: take over safely if worthwhile
    const safeOver = legal.filter((c) => beats(c, winPlay.card, led, m) && !canBeBeaten(c, hs, outside, after, seat));
    if (safeOver.length && trickPts >= 10) return safeOver.sort((a, b) => keepValue(a) - keepValue(b))[0];
    return lowest(legal);
  }

  const winners = legal.filter((c) => beats(c, winPlay.card, led, m));
  if (winners.length) {
    const safe = winners.filter((c) => last || !canBeBeaten(c, hs, outside, after, seat));
    const cost = (c: Card) => (isTrump(c, m) ? 30 + rankStrength(c, m) : rankStrength(c, m)) - cardPoints(c, m) * 0.2;
    if (safe.length) {
      const w = safe.sort((a, b) => cost(a) - cost(b))[0];
      const gain = trickPts + cardPoints(w, m);
      const isT = isTrump(w, m) && led !== (m.kind === 'trump' ? m.suit : '');
      const bigTrump = isTrump(w, m) && (w.rank === 11 || w.rank === 9);
      if (!isT || gain >= 10 || hs.tricks.length >= 7) {
        if (!bigTrump || gain >= 14 || hs.tricks.length >= 6) return w;
      }
    }
    // partner still to play after me? keep low and hope
    if (!after.includes(partner) && last === false && winners.length && trickPts >= 15) {
      const w = winners.sort((a, b) => cost(a) - cost(b))[0];
      if (!isTrump(w, m)) return w;
    }
  }
  // discard: avoid points unless partner can still win
  return lowest(legal);
}

// ---------------------------------------------------------------- trump choice

export function trumpScore(hand: Card[], mode: Mode): number {
  if (mode.kind === 'coiffeur') return trumpScore(hand, { kind: mode.start }) * 0.65 + trumpScore(hand, { kind: mode.start === 'obenabe' ? 'undenufe' : 'obenabe' }) * 0.35 - 2;
  if (mode.kind === 'slalom') return (trumpScore(hand, { kind: 'obenabe' }) + trumpScore(hand, { kind: 'undenufe' })) / 2 - 4;
  if (mode.kind === 'misere') return hand.reduce((s, c) => s + (c.rank <= 8 ? 9 : c.rank <= 10 ? 3 : -8), 0);
  if (mode.kind === 'trump') {
    const T = mode.suit;
    const tr = hand.filter((c) => c.suit === T);
    let s = 0;
    for (const c of tr) s += ({ 11: 26, 9: 18, 14: 12, 13: 8, 12: 7, 10: 7, 8: 5, 7: 5, 6: 5 } as Record<number, number>)[c.rank];
    s += Math.max(0, tr.length - 3) * 8;
    if (tr.length <= 2) s -= 20;
    for (const su of SUITS) {
      if (su === T) continue;
      const sc = hand.filter((c) => c.suit === su);
      if (sc.some((c) => c.rank === 14)) s += 10;
      if (sc.some((c) => c.rank === 14) && sc.some((c) => c.rank === 13)) s += 5;
      if (sc.length === 0) s += 4;
    }
    return s;
  }
  const order = mode.kind === 'obenabe' ? [14, 13, 12, 11, 10, 9, 8, 7, 6] : [6, 7, 8, 9, 10, 11, 12, 13, 14];
  let s = 0;
  for (const su of SUITS) {
    const ranks = new Set(hand.filter((c) => c.suit === su).map((c) => c.rank as number));
    let sure = 0;
    for (const r of order) {
      if (ranks.has(r)) sure++;
      else break;
    }
    // length behind top cards becomes good later
    const len = ranks.size;
    s += sure * 17 + (sure > 0 ? Math.max(0, len - sure) * 6 : 0);
    if (sure === 0 && len > 0 && len <= 2) s -= 6;
    if (ranks.has(8)) s += 2;
  }
  return s;
}

export type TrumpDecision = { type: 'push' } | { type: 'mode'; mode: Mode };

const PUSH_THRESHOLD = 68;

export function heuristicTrump(hand: Card[], canPush: boolean, level: AiLevel, modes: Mode[]): TrumpDecision {
  if (level === 1) {
    const counts = SUITS.map((s) => hand.filter((c) => c.suit === s).length);
    const best = counts.indexOf(Math.max(...counts));
    return { type: 'mode', mode: { kind: 'trump', suit: SUITS[best] } };
  }
  let best: Mode = modes[0];
  let bs = -Infinity;
  for (const m of modes) {
    const s = trumpScore(hand, m);
    if (s > bs) { bs = s; best = m; }
  }
  if (canPush && bs < PUSH_THRESHOLD) return { type: 'push' };
  return { type: 'mode', mode: best };
}

// ---------------------------------------------------------------- level 3: Monte Carlo

export function sampleHands(view: AiView, rng: () => number): Card[][] | null {
  const { hs, seat, handSizes, known } = view;
  const assigned = new Set<number>();
  for (const k of known) for (const c of k) assigned.add(idx36(c));
  const mine = new Set(hs.hands[seat].map(idx36));
  const unknown = fullDeck().filter((c) => !hs.played[idx36(c)] && !mine.has(idx36(c)) && !assigned.has(idx36(c)));
  const all = Array.from({ length: hs.n }, (_, p) => p);
  const others = all.filter((p) => p !== seat);
  const canHold = (p: number, c: Card) =>
    !hs.voids[p][suitIndex(c.suit)] || (isTrump(c, effMode(hs)) && c.rank === 11);
  const SINK = hs.n; // pseudo player holding dead cards
  for (let attempt = 0; attempt < 40; attempt++) {
    const hands: Card[][] = all.map((p) => (p === seat ? hs.hands[seat].slice() : known[p].slice()));
    hands.push([]);
    const cap = all.map((p) => (p === seat ? 0 : handSizes[p] - known[p].length));
    cap.push(view.dead ?? 0);
    const cards = shuffle(unknown, rng).sort(
      (a, b) => others.filter((p) => canHold(p, a)).length - others.filter((p) => canHold(p, b)).length,
    );
    let ok = true;
    for (const c of cards) {
      const elig = others.filter((p) => cap[p] > 0 && canHold(p, c));
      if (cap[SINK] > 0) elig.push(SINK);
      if (!elig.length) { ok = false; break; }
      // weight by remaining capacity
      const tot = elig.reduce((s, p) => s + cap[p], 0);
      let r = rng() * tot;
      let chosen = elig[0];
      for (const p of elig) { r -= cap[p]; if (r <= 0) { chosen = p; break; } }
      hands[chosen].push(c);
      cap[chosen]--;
    }
    if (ok) { hands.pop(); return hands; }
  }
  // fallback: ignore voids
  const hands: Card[][] = all.map((p) => (p === seat ? hs.hands[seat].slice() : known[p].slice()));
  const cards = shuffle(unknown, rng);
  let i = 0;
  for (const p of others) while (hands[p].length < handSizes[p]) hands[p].push(cards[i++]);
  return hands;
}

export function rollout(h: HandState, chooser: number): void {
  while (!handOver(h)) applyPlay(h, heuristicCard(h, h.turn, chooser));
}

export function teamDiff(h: HandState, team: number, bonus = 100): number {
  const p = handTrickPoints(h, bonus);
  return p[team] - p[1 - team];
}

export function monteCarloCard(view: AiView, rng: () => number, budgetMs = 350, maxSamples = 300, evalFn?: (sim: HandState, team: number) => number, policy?: (h: HandState) => Card, legalFn?: (h: HandState) => Card[]): Card {
  const { hs, seat } = view;
  const legal = legalFn ? legalFn(hs) : legalCards(hs.hands[seat], hs.trick, effMode(hs));
  if (legal.length === 1) return legal[0];
  const scores = new Array(legal.length).fill(0);
  const t0 = performance.now();
  let n = 0;
  while (n < maxSamples && (n < 20 || performance.now() - t0 < budgetMs)) {
    const hands = sampleHands(view, rng);
    if (!hands) break;
    for (let i = 0; i < legal.length; i++) {
      const sim = cloneHandState(hs);
      sim.hands = hands.map((x) => x.slice());
      applyPlay(sim, legal[i]);
      if (policy) { while (!handOver(sim)) applyPlay(sim, policy(sim)); } else rollout(sim, view.chooser);
      scores[i] += evalFn ? evalFn(sim, hs.teams[seat]) : teamDiff(sim, hs.teams[seat], view.matchBonus);
    }
    n++;
  }
  let best = 0;
  for (let i = 1; i < legal.length; i++) if (scores[i] > scores[best]) best = i;
  return legal[best];
}

function monteCarloTrump(hand: Card[], seat: number, forehand: number, canPush: boolean, g: SchieberGame, rng: () => number, budgetMs = 900): TrumpDecision {
  const team = teamOf(seat);
  const mine = new Set(hand.map(idx36));
  const rest = fullDeck().filter((c) => !mine.has(idx36(c)));
  const modes = configModes(g.config);
  const options: TrumpDecision[] = modes.map((m) => ({ type: 'mode', mode: m }) as TrumpDecision);
  if (canPush) options.push({ type: 'push' });
  const tot = new Array(options.length).fill(0);
  const t0 = performance.now();
  let n = 0;
  while (n < 200 && (n < 12 || performance.now() - t0 < budgetMs)) {
    const sh = shuffle(rest, rng);
    const hands: Card[][] = [];
    let k = 0;
    for (let p = 0; p < 4; p++) hands.push(p === seat ? hand.slice() : sh.slice(k * 9, (k++ + 1) * 9));
    options.forEach((o, i) => {
      let mode: Mode;
      let chooser = seat;
      if (o.type === 'push') {
        chooser = (seat + 2) % 4;
        const d = heuristicTrump(hands[chooser], false, 2, modes);
        mode = (d as { mode: Mode }).mode;
      } else mode = o.mode;
      if (mode.kind === 'slalom' && !mode.start) {
        const fh = hands[forehand];
        mode = { kind: 'slalom', start: trumpScore(fh, { kind: 'obenabe' }) >= trumpScore(fh, { kind: 'undenufe' }) ? 'obenabe' : 'undenufe' };
      }
      const h = newHandState(mode, hands, forehand);
      rollout(h, chooser);
      let diff = teamDiff(h, team, g.config.matchBonus);
      if (g.config.weis) {
        const decl = [0, 1, 2, 3].map((p) => ({ player: p, weis: findWeis(hands[p], { vierBuurNell: g.config.vierBuurNell }) }));
        const r = resolveWeis(decl, mode, forehand);
        diff += r.points[team] - r.points[1 - team];
      }
      tot[i] += diff * multiplier(mode, g.config.multipliers);
    });
    n++;
  }
  let best = 0;
  for (let i = 1; i < options.length; i++) if (tot[i] > tot[best]) best = i;
  return options[best];
}

// ---------------------------------------------------------------- public API

const budget = { cardMs: 350, trumpMs: 900, cardSamples: 300 };
export function setAiBudget(b: Partial<typeof budget>) { Object.assign(budget, b); }

export function aiChooseTrump(g: SchieberGame, level: AiLevel, rng: () => number = Math.random): TrumpDecision {
  const seat = trumpDecider(g);
  const hand = g.dealtHands[seat];
  const canPush = !g.pushed;
  if (level === 3) return monteCarloTrump(hand, seat, g.forehand, canPush, g, rng, budget.trumpMs);
  return heuristicTrump(hand, canPush, level, configModes(g.config));
}

/** Vorhand decides whether a Slalom starts with Obenabe or Undenufe. */
export function aiChooseSlalomStart(g: SchieberGame, level: AiLevel, rng: () => number = Math.random): 'obenabe' | 'undenufe' {
  const seat = g.forehand;
  const hand = g.dealtHands[seat];
  if (level === 1) return rng() < 0.5 ? 'obenabe' : 'undenufe';
  if (level === 2) return trumpScore(hand, { kind: 'obenabe' }) >= trumpScore(hand, { kind: 'undenufe' }) ? 'obenabe' : 'undenufe';
  const team = teamOf(seat);
  const mine = new Set(hand.map(idx36));
  const rest = fullDeck().filter((c) => !mine.has(idx36(c)));
  const tot = { obenabe: 0, undenufe: 0 };
  const t0 = performance.now();
  for (let n = 0; n < 200 && (n < 12 || performance.now() - t0 < budget.trumpMs / 2); n++) {
    const sh = shuffle(rest, rng);
    let k = 0;
    const hands: Card[][] = [0, 1, 2, 3].map((p) => (p === seat ? hand.slice() : sh.slice(k * 9, (k++ + 1) * 9)));
    for (const start of ['obenabe', 'undenufe'] as const) {
      const h = newHandState({ kind: 'slalom', start }, hands, seat);
      rollout(h, g.chooser!);
      tot[start] += teamDiff(h, team, g.config.matchBonus);
    }
  }
  return tot.obenabe >= tot.undenufe ? 'obenabe' : 'undenufe';
}

export function aiChooseCard(g: PlayContext, level: AiLevel, rng: () => number = Math.random): Card {
  const view = makeView(g, g.hs!.turn);
  if (level === 1) return level1Card(view.hs, view.seat, rng);
  if (level === 2) return heuristicCard(view.hs, view.seat, view.chooser);
  return monteCarloCard(view, rng, budget.cardMs, budget.cardSamples);
}

export { RANKS };
