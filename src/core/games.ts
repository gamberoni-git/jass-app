export interface GameInfo {
  id: string;
  name: string;
  players: string;
  short: string;
  available: boolean;
}

// Descriptions are only filled in once the rules have been agreed and implemented.
export const GAMES: GameInfo[] = [
  { id: 'schieber', name: 'Schieber', players: '4', short: 'Der Klassiker: Trumpf ansagen oder schieben.', available: true },
  { id: 'coiffeur', name: 'Coiffeur', players: '4', short: 'Jede Spalte einmal spielen, höherer Multiplikator für starke Karten.', available: true },
  { id: 'differenzler', name: 'Differenzler', players: '4', short: 'Punkte vorhersagen – die Differenz zählt als Strafpunkte.', available: true },
  { id: 'bieter', name: 'Bieter', players: '3', short: 'Wer am meisten bietet, wird König und spielt allein gegen zwei.', available: true },
  { id: 'sidi-barani', name: 'Sidi Barani', players: '4', short: 'Schieber mit Reizen: Punkte und Trumpf bieten, doppeln, kontern.', available: true },
  { id: 'pandur', name: 'Pandur', players: '3–4', short: 'Steigern bis Pandur: allein gegen alle, Misère oder alle Stiche.', available: true },
  { id: 'handjass', name: 'Handjass', players: '3–4', short: 'Jeder für sich: Striche holen, Kartoffeln vermeiden.', available: true },
  { id: 'molotov', name: 'Molotow', players: '3–6', short: 'Möglichst wenig Punkte: Obenabe, bis jemand den Trumpf bestimmt.', available: true },
  { id: 'schellenjass', name: 'Schellenjass', players: '3–5', short: 'Keine Schellen (Herz) holen – oder alle neun: Turi!', available: true },
  { id: 'tschu-sepp', name: 'Tschau Sepp', players: '2–5', short: 'Karten loswerden: Farbe oder Bild legen, Sonderkarten, „Tschau“ und „Sepp“ nicht vergessen.', available: true },
  { id: 'arschloechle', name: 'Arschlöchle', players: '4–7', short: 'Karten loswerden: König werden, nicht Arschloch – der muss seine besten Karten abgeben.', available: true },
  { id: 'hose-abe', name: 'Hose abe', players: '2–7', short: 'Drei Karten, tauschen oder klopfen – mit Ass und zwei Bildern heisst es: Hose abe!', available: true },
  { id: 'chratze', name: 'Chratze', players: '2–7', short: 'Vier Karten, um den Topf spielen: Chratze, Mitgo oder Weg.', available: true },
];
