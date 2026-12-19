import { useSyncExternalStore } from 'react';

/** German card art: own drawing ('classic') or the free SVG set by Diego Steiner (CC BY-NC-SA 4.0, 'svg'). */
export type DeArt = 'classic' | 'svg';
const KEY = 'jass.deArt2'; // new key: SVG set is the default since the user picked it
const listeners = new Set<() => void>();
let current: DeArt = (() => { try { return (localStorage.getItem(KEY) as DeArt) === 'classic' ? 'classic' : 'svg'; } catch { return 'svg'; } })();

export function setDeArt(v: DeArt) {
  current = v;
  try { localStorage.setItem(KEY, v); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
export function useDeArt(): DeArt {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current);
}

const files = import.meta.glob('../assets/ch/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export function svgCardUrl(suit: string, rank: number): string | undefined {
  return files[`../assets/ch/${suit}${rank}.svg`];
}

export const DE_ART_CREDIT = 'SVG-Jasskarten: Diego Steiner, github.com/diegosteiner/ch_jasskarten_svg, Lizenz CC BY-NC-SA 4.0';
