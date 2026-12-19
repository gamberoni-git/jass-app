import type { DeckStyle } from '../../core/cards';
import { SUIT_NAMES } from '../../core/cards';
import type { ColumnId } from './state';

export function columnLabel(id: ColumnId, style: DeckStyle): string {
  switch (id) {
    case 'E': case 'R': case 'H': case 'S': return SUIT_NAMES[style][id];
    case 'obenabe': return 'Obenabe';
    case 'undenufe': return 'Undenufe';
    case 'joker1': return 'Joker 1';
    case 'joker2': return 'Joker 2';
    case 'slalom': return 'Slalom';
    case 'coiffeur': return 'Coiffeur 5/4';
  }
}
