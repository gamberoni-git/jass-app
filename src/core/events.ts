/** Something a player did or said, shown as a speech bubble at the seat. */
export interface SeatEvent { seat: number; text: string; id: number }

/** Records an event on `g` (changes `g`); only the latest events are kept. */
export function emit(g: { events: SeatEvent[]; evId: number }, seat: number, text: string) {
  g.evId++;
  g.events = [...g.events.slice(-20), { seat, text, id: g.evId }];
}
