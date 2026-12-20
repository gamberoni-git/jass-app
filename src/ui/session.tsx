import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { DeckStyle } from '../core/cards';
import { GAMES } from '../core/games';

/** A saved game in progress (one slot per game type, kept in localStorage). */
export interface SavedGame {
  game: string;
  style: DeckStyle;
  config: unknown;
  state: unknown;
  savedAt: number;
  v: 1;
}

const PREFIX = 'jass.save.';

export function gameName(id: string): string {
  return GAMES.find((g) => g.id === id)?.name ?? id;
}

export function loadSaved(game: string): SavedGame | null {
  try {
    const s = localStorage.getItem(PREFIX + game);
    if (!s) return null;
    const v = JSON.parse(s) as SavedGame;
    return v && v.v === 1 && v.state ? v : null;
  } catch {
    return null;
  }
}

export function listSaved(): SavedGame[] {
  return GAMES.map((g) => loadSaved(g.id)).filter((x): x is SavedGame => !!x).sort((a, b) => b.savedAt - a.savedAt);
}

export function writeSaved(s: SavedGame): boolean {
  try {
    localStorage.setItem(PREFIX + s.game, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function deleteSaved(game: string) {
  try { localStorage.removeItem(PREFIX + game); } catch { /* ignore */ }
}

interface Snapshot { config: unknown; style: DeckStyle; state: unknown }

interface Session {
  game: string;
  initial: unknown;
  snap: { current: Snapshot | null };
  onSaved?: () => void;
}

const Ctx = createContext<Session | null>(null);

/** Wraps a running game table: provides the game name, the resumed state and the save action. */
export function GameSession({ game, initial, onSaved, children }: { game: string; initial?: unknown; onSaved?: () => void; children: ReactNode }) {
  const snap = useRef<Snapshot | null>(null);
  return <Ctx.Provider value={{ game, initial, snap, onSaved }}>{children}</Ctx.Provider>;
}

/** useState for the game state of a table: starts from a resumed save if there is one and makes the state saveable. */
export function useGameState<T>(config: unknown, style: DeckStyle, create: () => T): [T, Dispatch<SetStateAction<T>>] {
  const initial = useResumedState<T>();
  const [g, setG] = useState<T>(() => initial ?? create());
  useSaveSnapshot(config, style, g);
  return [g, setG];
}

/** The saved state the current table is resumed from (undefined for a new game). */
export function useResumedState<T>(): T | undefined {
  return useContext(Ctx)?.initial as T | undefined;
}

/** Keeps the latest game state available for "save and quit". */
export function useSaveSnapshot(config: unknown, style: DeckStyle, state: unknown) {
  const s = useContext(Ctx);
  useEffect(() => {
    if (s) s.snap.current = { config, style, state };
  });
}

/** Name of the game being played and save action (null outside a game). */
export function useSession() {
  const s = useContext(Ctx);
  if (!s) return null;
  return {
    name: gameName(s.game),
    canSave: !!s.onSaved,
    save: (): boolean => {
      const c = s.snap.current;
      if (!c) return false;
      const ok = writeSaved({ game: s.game, style: c.style, config: c.config, state: c.state, savedAt: Date.now(), v: 1 });
      if (ok) s.onSaved?.();
      return ok;
    },
  };
}

/** Game name + "save and quit" button shown on the felt. */
export function FeltHead() {
  const s = useSession();
  const [err, setErr] = useState(false);
  if (!s) return null;
  return (
    <div className="felt-head">
      <span className="felt-game">{s.name}</span>
      {s.canSave && <button className="save-btn" onClick={() => setErr(!s.save())} title="Spielstand speichern und beenden">
        {err ? 'Speichern fehlgeschlagen' : 'Speichern & beenden'}
      </button>}
    </div>
  );
}

export function savedLabel(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}. ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** True when the current table was started from a saved game. */
export function useIsResumed(): boolean {
  const s = useContext(Ctx);
  return !!s?.initial;
}
