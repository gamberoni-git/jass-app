import { named } from './playerNames';

/** Seats counterclockwise from you (seat 0): name and position on the table, by number of players. */
const SEATS: Record<number, [name: string, position: string][]> = {
  2: [['Du', 'bottom'], ['Gegenüber', 'top']],
  3: [['Du', 'bottom'], ['Rechts', 'right'], ['Links', 'left']],
  4: [['Du', 'bottom'], ['Rechts', 'right'], ['Gegenüber', 'top'], ['Links', 'left']],
  5: [['Du', 'bottom'], ['Rechts', 'right'], ['Oben rechts', 'topright'], ['Oben links', 'topleft'], ['Links', 'left']],
  6: [['Du', 'bottom'], ['Rechts', 'right'], ['Oben rechts', 'topright'], ['Gegenüber', 'top'], ['Oben links', 'topleft'], ['Links', 'left']],
  7: [['Du', 'bottom'], ['Rechts', 'right'], ['Oben rechts', 'topright'], ['Oben Mitte rechts', 'tmr'], ['Oben Mitte links', 'tml'], ['Oben links', 'topleft'], ['Links', 'left']],
};

export const seatNames = (players: number): string[] => named(SEATS[players].map(([name]) => name));
export const seatPositions = (players: number): string[] => SEATS[players].map(([, position]) => position);

const SHORT: Record<string, string> = { 'Oben Mitte rechts': 'Mitte re.', 'Oben Mitte links': 'Mitte li.' };
export const shortSeatName = (name: string): string => SHORT[name] ?? name;
