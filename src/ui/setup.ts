import type { DeckStyle } from '../core/cards';

/** Card style and rule settings of one Jass type, as kept in localStorage. */
export interface GameSetup<C> { style: DeckStyle; config: C }

export interface SetupProps<C> {
  value: GameSetup<C>;
  onChange: (v: GameSetup<C>) => void;
  onStart: () => void;
  onBack: () => void;
}

export function loadSetup<C>(key: string, normalize: (c: Partial<C>) => C): GameSetup<C> {
  try {
    const s = localStorage.getItem(key);
    if (s) {
      const v = JSON.parse(s) as Partial<GameSetup<C>>;
      return { style: v.style ?? 'de', config: normalize(v.config ?? {}) };
    }
  } catch { /* ignore */ }
  return { style: 'de', config: normalize({}) };
}

export function saveSetup<C>(key: string, v: GameSetup<C>) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
}

/** Number from an input field; anything invalid or below `min` becomes `min`. */
export function decimalInput(v: string, min: number): number {
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) && n >= min ? n : min;
}

export function intInput(v: string, min: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= min ? Math.round(n) : min;
}
