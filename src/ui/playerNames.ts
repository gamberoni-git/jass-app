import { useSyncExternalStore } from 'react';

/**
 * Custom player names. Tables name seats by position ("Rechts", "Gegenüber", …);
 * the user can replace each positional name by a real name. "Du" stays "Du" in texts,
 * the own name only labels your own seat on the table.
 */
export const NAME_SLOTS = ['Du', 'Rechts', 'Gegenüber', 'Links', 'Oben rechts', 'Oben links', 'Oben Mitte rechts', 'Oben Mitte links'] as const;
export type NameSlot = (typeof NAME_SLOTS)[number];
const ALIAS: Record<string, NameSlot> = { Partner: 'Gegenüber' };

const KEY = 'jass.names';
const listeners = new Set<() => void>();
let custom: Partial<Record<NameSlot, string>> = (() => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; }
})();
let version = 0;

/** Display name for a positional default name ("Du" is never replaced). */
export function nm(label: string): string {
  if (label === 'Du') return label;
  const slot = ALIAS[label] ?? (label as NameSlot);
  return custom[slot]?.trim() || label;
}
export function named(labels: string[]): string[] { return labels.map(nm); }
export function ownName(): string { return custom.Du?.trim() || 'Du'; }
export function customName(slot: NameSlot): string { return custom[slot] ?? ''; }

/** A module-level name list that is kept up to date in place. */
const live: { arr: string[]; defaults: string[] }[] = [];
export function liveNames(defaults: string[]): string[] {
  const arr = named(defaults);
  live.push({ arr, defaults });
  return arr;
}

export function setCustomName(slot: NameSlot, value: string) {
  custom = { ...custom, [slot]: value.slice(0, 16) };
  try { localStorage.setItem(KEY, JSON.stringify(custom)); } catch { /* ignore */ }
  for (const l of live) l.defaults.forEach((d, i) => { l.arr[i] = nm(d); });
  version++;
  listeners.forEach((f) => f());
}
export function usePlayerNames(): number {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version);
}
