import { GAMES } from '../core/games';
import { SuitIcon } from './SuitIcon';

export function StartScreen({ onSelect, onCards, onOnline, onlineResume }: { onSelect: (id: string) => void; onCards: () => void; onOnline: () => void; onlineResume: boolean }) {
  return (
    <div className="start">
      <header className="start-header">
        <div className="logo">
          <SuitIcon suit="E" style="de" size={34} />
          <SuitIcon suit="R" style="de" size={34} />
          <h1>Jass</h1>
          <SuitIcon suit="S" style="de" size={34} />
          <SuitIcon suit="H" style="de" size={34} />
        </div>
        <p>Wähle eine Jassart</p>
      </header>
      <button className="online-tile" onClick={onOnline}>
        <span className="game-name">{onlineResume ? 'Online-Partie fortsetzen' : 'Online mit Freunden spielen'}</span>
        <span className="game-short">Tisch erstellen, Link teilen, freie Plätze spielt der Computer.</span>
      </button>
      <div className="game-grid">
        {GAMES.map((g) => (
          <button key={g.id} className={`game-tile ${g.available ? '' : 'soon'}`} onClick={() => g.available && onSelect(g.id)} disabled={!g.available}>
            <span className="game-name">{g.name}</span>
            <span className="game-players">{g.players} Spieler</span>
            <span className="game-short">{g.available ? g.short : 'Bald verfügbar'}</span>
          </button>
        ))}
      </div>
      <p className="footer-link"><button className="link" onClick={onCards}>Kartenübersicht</button></p>
    </div>
  );
}
