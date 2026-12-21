import { useEffect, useState } from 'react';
import { StartScreen } from './ui/StartScreen';
import { FrenchCardSprite } from './ui/CardView';
import { CardGallery } from './ui/CardGallery';
import { GameSession, listSaved, deleteSaved, type SavedGame } from './ui/session';
import { loadSetup, saveSetup, type GameSetup } from './ui/setup';
import { GAME_MODULES } from './games/registry';
import { Online } from './online/Online';
import { loadSlot, normalizeCode } from './online/room';

function initialJoin(): string | null {
  const c = new URLSearchParams(location.search).get('join');
  return c ? normalizeCode(c) : null;
}

const loadAllSetups = (): Record<string, GameSetup<unknown>> =>
  Object.fromEntries(Object.entries(GAME_MODULES).map(([id, m]) => [id, loadSetup(m.storageKey, m.normalize)]));

type Screen = { name: 'start' } | { name: 'cards' } | { name: 'online' } | { name: 'setup'; game: string } | { name: 'play'; game: string };

export default function App() {
  const [screen, setScreen] = useState<Screen>(() => (initialJoin() ? { name: 'online' } : location.hash === '#karten' ? { name: 'cards' } : { name: 'start' }));
  const [joinCode, setJoinCode] = useState<string | null>(initialJoin);
  const [setups, setSetups] = useState(loadAllSetups);
  const updateSetup = (game: string, v: GameSetup<unknown>) => {
    setSetups((all) => ({ ...all, [game]: v }));
    saveSetup(GAME_MODULES[game].storageKey, v);
  };

  // Saved games: resuming restores the game's settings, then starts the table from the saved state.
  const [saved, setSaved] = useState<SavedGame[]>(listSaved);
  const [resume, setResume] = useState<SavedGame | null>(null);
  const resumeGame = (s: SavedGame) => {
    updateSetup(s.game, { style: s.style, config: s.config });
    setResume(s);
    setScreen({ name: 'play', game: s.game });
  };
  useEffect(() => {
    if (screen.name !== 'play') setResume(null);
    if (screen.name === 'start') setSaved(listSaved());
  }, [screen]);
  const goStart = () => { setResume(null); setSaved(listSaved()); setScreen({ name: 'start' }); };

  return (
    <>
      <FrenchCardSprite />
      {renderScreen()}
    </>
  );

  function renderScreen() {
    switch (screen.name) {
      case 'online': {
        const leave = () => {
          if (joinCode) { history.replaceState(null, '', location.pathname); setJoinCode(null); }
          setScreen({ name: 'start' });
        };
        return <Online joinCode={joinCode} onExit={leave} onRules={(game) => { leave(); setScreen({ name: 'setup', game }); }} />;
      }
      case 'cards':
        return <CardGallery onBack={() => { history.replaceState(null, '', ' '); setScreen({ name: 'start' }); }} />;
      case 'setup': {
        const { game } = screen;
        const { Setup } = GAME_MODULES[game];
        return <Setup key={game} value={setups[game]} onChange={(v) => updateSetup(game, v)} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game })} />;
      }
      case 'play': {
        const { game } = screen;
        const { Table } = GAME_MODULES[game];
        return (
          <GameSession key={`${game}-${resume?.savedAt ?? 'new'}`} game={game} initial={resume?.game === game ? resume.state : undefined} onSaved={goStart}>
            <Table config={setups[game].config} style={setups[game].style} onExit={() => setScreen({ name: 'setup', game })} />
          </GameSession>
        );
      }
      default:
        return (
          <StartScreen
            onSelect={(id) => { setResume(null); setScreen({ name: 'setup', game: id }); }}
            onCards={() => setScreen({ name: 'cards' })}
            onOnline={() => setScreen({ name: 'online' })}
            onlineResume={!!loadSlot()}
            saved={saved}
            onResume={resumeGame}
            onDelete={(id) => { deleteSaved(id); setSaved(listSaved()); }}
          />
        );
    }
  }
}
