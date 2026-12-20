import { GAMES } from '../core/games';
import { SuitIcon } from './SuitIcon';
import { gameName, savedLabel, type SavedGame } from './session';

export function StartScreen({ onSelect, onCards, onOnline, onlineResume, saved = [], onResume, onDelete }: { onSelect: (id: string) => void; onCards: () => void; onOnline: () => void; onlineResume: boolean; saved?: SavedGame[]; onResume?: (s: SavedGame) => void; onDelete?: (id: string) => void }) {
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
      {saved.length > 0 && (
        <section className="saved-list">
          <h2>Gespeicherte Spiele</h2>
          {saved.map((s) => (
            <div key={s.game} className="saved-row">
              <button className="saved-resume" onClick={() => onResume?.(s)}>
                <span className="game-name">{gameName(s.game)} fortsetzen</span>
                <span className="game-short">gespeichert {savedLabel(s.savedAt)}</span>
              </button>
              <button className="saved-del" onClick={() => onDelete?.(s.game)} aria-label={`${gameName(s.game)}: Spielstand löschen`} title="Spielstand löschen">✕</button>
            </div>
          ))}
        </section>
      )}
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
