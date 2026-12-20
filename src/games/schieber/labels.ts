import { liveNames } from '../../ui/playerNames';
import type { DeckStyle } from '../../core/cards';
import { SUIT_NAMES } from '../../core/cards';
import type { Mode, ModeKey } from './rules';

export function modeLabel(m: Mode, style: DeckStyle): string {
  switch (m.kind) {
    case 'obenabe': return 'Obenabe';
    case 'undenufe': return 'Undenufe';
    case 'slalom': return m.start ? `Slalom ${m.start === 'obenabe' ? '▲▼' : '▼▲'}` : 'Slalom';
    case 'misere': return 'Misère';
    case 'coiffeur': return `Coiffeur ${m.start === 'obenabe' ? '5▲ 4▼' : '5▼ 4▲'}`;
    default: return SUIT_NAMES[style][m.suit];
  }
}

export function modeKeyLabel(k: ModeKey, style: DeckStyle): string {
  if (k.startsWith('trump-')) return SUIT_NAMES[style][k.slice(6) as 'S'];
  return modeLabel({ kind: k } as Mode, style);
}

export const SEAT_NAMES = liveNames(['Du', 'Rechts', 'Partner', 'Links']);
export const LEVEL_NAMES: Record<number, string> = { 1: 'Anfänger', 2: 'Fortgeschritten', 3: 'Profi' };
