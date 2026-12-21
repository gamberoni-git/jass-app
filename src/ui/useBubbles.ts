import { useEffect, useRef, useState } from 'react';
import type { SeatEvent } from '../core/events';
import { useIsResumed } from './session';

/** setTimeout whose pending calls are cancelled when the table closes. */
export function useTimers() {
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
}

/** Speech bubbles per seat that disappear after `defaultMs`. */
export function useBubbles(defaultMs = 2200) {
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const later = useTimers();
  const bubble = (seat: number, text: string, ms = defaultMs) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    later(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms);
  };
  const clearBubbles = () => setBubbles({});
  return { bubbles, bubble, clearBubbles, later };
}

/** Speech bubbles for the events a game state records. Events from before a resumed save are not shown again. */
export function useEventBubbles(g: { events: SeatEvent[]; evId: number }, ms: number, toText: (text: string) => string = (t) => t) {
  const { bubbles, bubble, clearBubbles, later } = useBubbles(ms);
  const seen = useRef(useIsResumed() ? g.evId : 0);
  useEffect(() => {
    for (const e of g.events) if (e.id > seen.current) bubble(e.seat, toText(e.text));
    seen.current = g.evId;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);
  return { bubbles, clearBubbles: () => { clearBubbles(); seen.current = 0; }, later };
}
