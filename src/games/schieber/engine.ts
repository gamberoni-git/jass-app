import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { sameCard } from '../../core/cards';
import type { Mode } from './rules';
import { teamOf, weisLabel } from './rules';
import type { AiLevel, CompletedTrick, SchieberConfig, SchieberGame } from './state';
import { chooseMode, chooseSlalomStart, legalFor, newGame, nextHand, playCard, push, trumpDecider } from './state';
import { aiChooseCard, aiChooseSlalomStart, aiChooseTrump } from './ai';
import { modeLabel } from './labels';

/** Everything a seat can do in a Schieber game. Used locally and sent over the network. */
export type SchieberAction =
  | { type: 'play'; card: Card }
  | { type: 'push' }
  | { type: 'mode'; mode: Mode }
  | { type: 'slalom'; start: 'obenabe' | 'undenufe' }
  | { type: 'next' }
  | { type: 'restart' };

export interface Bubble { seat: number; text: string; ms: number }

/** Seat that has to act now (null when nobody has to, e.g. between hands). */
export function actorOf(g: SchieberGame): number | null {
  if (g.phase === 'trump') return trumpDecider(g);
  if (g.phase === 'slalomStart') return g.forehand;
  if (g.phase === 'play' && g.hs) return g.hs.turn;
  return null;
}

/**
 * Apply an action of `seat`. Returns null if the action is not allowed (wrong seat, wrong phase,
 * illegal card) so that network input can never corrupt the game.
 */
export function applyAction(g: SchieberGame, seat: number, a: SchieberAction, style: DeckStyle = 'de'): { g: SchieberGame; bubbles: Bubble[]; trick: CompletedTrick | null } | null {
  const bubbles: Bubble[] = [];
  try {
    switch (a.type) {
      case 'next':
        if (g.phase !== 'handEnd') return null;
        return { g: nextHand(g), bubbles, trick: null };
      case 'restart':
        if (g.phase !== 'gameOver') return null;
        return { g: newGame(g.config), bubbles, trick: null };
      case 'push':
        if (g.phase !== 'trump' || actorOf(g) !== seat) return null;
        bubbles.push({ seat, text: 'Ich schiebe', ms: 2200 });
        return { g: push(g), bubbles, trick: null };
      case 'mode':
        if (g.phase !== 'trump' || actorOf(g) !== seat) return null;
        bubbles.push({ seat, text: modeLabel(a.mode, style), ms: 2200 });
        return { g: chooseMode(g, a.mode), bubbles, trick: null };
      case 'slalom':
        if (g.phase !== 'slalomStart' || actorOf(g) !== seat) return null;
        bubbles.push({ seat, text: a.start === 'obenabe' ? 'Slalom: zuerst Obenabe' : 'Slalom: zuerst Undenufe', ms: 2200 });
        return { g: chooseSlalomStart(g, a.start), bubbles, trick: null };
      case 'play': {
        if (g.phase !== 'play' || !g.hs || actorOf(g) !== seat) return null;
        if (!legalFor(g.hs).some((c) => sameCard(c, a.card))) return null;
        const before = g.hs.tricks.length;
        const ng = playCard(g, a.card);
        if (ng.stoeckScored && !g.stoeckScored) bubbles.push({ seat, text: 'Stöck!', ms: 2200 });
        let trick: CompletedTrick | null = null;
        if (ng.hs!.tricks.length > before) {
          trick = ng.lastTrick;
          if (ng.hs!.tricks.length === 1 && ng.weisResolved && ng.config.weis) {
            for (const d of ng.weisDecl) if (d.weis.length && teamOf(d.player) === ng.weisWinnerTeam) bubbles.push({ seat: d.player, text: d.weis.map(weisLabel).join(' + ') + ' ✓', ms: 3200 });
          }
        }
        return { g: ng, bubbles, trick };
      }
    }
  } catch {
    return null;
  }
  return null;
}

const HIDDEN: Card = { suit: 'S', rank: 6 };

/** The game as seen from `seat`: other hands, unannounced weis and Stöck are hidden. */
export function redactFor(g: SchieberGame, seat: number): SchieberGame {
  const hide = (hands: Card[][]) => hands.map((h, i) => (i === seat ? h : h.map(() => HIDDEN)));
  return {
    ...g,
    dealtHands: hide(g.dealtHands),
    hs: g.hs ? { ...g.hs, hands: hide(g.hs.hands) } : null,
    weisDecl: g.weisDecl.map((d) => (d.player === seat || (g.weisResolved && teamOf(d.player) === g.weisWinnerTeam) ? d : { ...d, weis: [] })),
    stoeckPlayer: g.stoeckPlayer === seat || g.stoeckScored ? g.stoeckPlayer : null,
  };
}

export const TRICK_PAUSE_MS = 1300;

/**
 * Runs a Schieber game: state, computer players, speech bubbles and the short pause after each trick.
 * `isBot(seat)` decides which seats the computer plays. `onUpdate` is called after every change
 * (the online host uses it to send the new state to the guests).
 */
export function useSchieberEngine(opts: {
  config: SchieberConfig;
  /** resume a stored game (online host after reload) */
  initial?: SchieberGame;
  style: DeckStyle;
  isBot: (seat: number) => boolean;
  level: (seat: number) => AiLevel;
  onUpdate?: (g: SchieberGame, bubbles: Bubble[]) => void;
}) {
  const [g, setG] = useState<SchieberGame>(() => opts.initial ?? newGame(opts.config));
  const gRef = useRef(g);
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const timers = useRef<number[]>([]);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const showBubbles = useCallback((bs: Bubble[]) => {
    for (const b of bs) {
      setBubbles((x) => ({ ...x, [b.seat]: b.text }));
      const t = window.setTimeout(() => setBubbles((x) => { const n = { ...x }; if (n[b.seat] === b.text) delete n[b.seat]; return n; }), b.ms);
      timers.current.push(t);
    }
  }, []);

  const act = useCallback((seat: number, a: SchieberAction): boolean => {
    const r = applyAction(gRef.current, seat, a, optsRef.current.style);
    if (!r) return false;
    gRef.current = r.g;
    if (a.type === 'restart') setBubbles({});
    showBubbles(r.bubbles);
    if (r.trick) {
      setPause(r.trick);
      const t = window.setTimeout(() => setPause(null), TRICK_PAUSE_MS);
      timers.current.push(t);
    }
    setG(r.g);
    optsRef.current.onUpdate?.(r.g, r.bubbles);
    return true;
  }, [showBubbles]);

  // Drive computer players
  useEffect(() => {
    if (pause) return;
    const seat = actorOf(g);
    if (seat === null || !optsRef.current.isBot(seat)) return;
    const lvl = optsRef.current.level(seat);
    const delay = g.phase === 'play' ? 550 : 700;
    const t = window.setTimeout(() => {
      if (g.phase === 'trump') {
        const d = aiChooseTrump(g, lvl);
        act(seat, d.type === 'push' ? { type: 'push' } : { type: 'mode', mode: d.mode });
      } else if (g.phase === 'slalomStart') act(seat, { type: 'slalom', start: aiChooseSlalomStart(g, lvl) });
      else act(seat, { type: 'play', card: aiChooseCard(g, lvl) });
    }, delay);
    return () => clearTimeout(t);
  }, [g, pause, act]);

  return { g, pause, bubbles, act };
}

/** Guest side: shows the received state with the same trick pause and bubbles as the host. */
export function useRemoteSchieber(initial: SchieberGame) {
  const [g, setG] = useState<SchieberGame>(initial);
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const receive = useCallback((ng: SchieberGame, bs: Bubble[]) => {
    setG((old) => {
      const before = old.hs && ng.hs && old.handNo === ng.handNo ? old.hs.tricks.length : 0;
      if (ng.hs && ng.hs.tricks.length > before && ng.lastTrick) {
        setPause(ng.lastTrick);
        const t = window.setTimeout(() => setPause(null), TRICK_PAUSE_MS);
        timers.current.push(t);
      }
      return ng;
    });
    for (const b of bs) {
      setBubbles((x) => ({ ...x, [b.seat]: b.text }));
      const t = window.setTimeout(() => setBubbles((x) => { const n = { ...x }; if (n[b.seat] === b.text) delete n[b.seat]; return n; }), b.ms);
      timers.current.push(t);
    }
  }, []);

  return { g, pause, bubbles, receive };
}
