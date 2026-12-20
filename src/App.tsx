import { useEffect, useState } from 'react';
import { StartScreen } from './ui/StartScreen';
import { FrenchCardSprite } from './ui/CardView';
import { CardGallery } from './ui/CardGallery';
import { SchieberSetup, type SetupValue } from './games/schieber/SchieberSetup';
import { SchieberTable } from './games/schieber/SchieberTable';
import { DEFAULT_CONFIG, normalizeConfig } from './games/schieber/state';
import { CoiffeurSetup, type CoiffeurSetupValue } from './games/coiffeur/CoiffeurSetup';
import { CoiffeurTable } from './games/coiffeur/CoiffeurTable';
import { normalizeCoiffeur } from './games/coiffeur/state';
import { DiffSetup, type DiffSetupValue } from './games/differenzler/DiffSetup';
import { DiffTable } from './games/differenzler/DiffTable';
import { normalizeDiff } from './games/differenzler/state';
import { BieterSetup, type BieterSetupValue } from './games/bieter/BieterSetup';
import { BieterTable } from './games/bieter/BieterTable';
import { normalizeBieter } from './games/bieter/state';
import { SidiSetup, type SidiSetupValue } from './games/sidi/SidiSetup';
import { SidiTable } from './games/sidi/SidiTable';
import { normalizeSidi } from './games/sidi/state';
import { PandurSetup, type PandurSetupValue } from './games/pandur/PandurSetup';
import { PandurTable } from './games/pandur/PandurTable';
import { normalizePandur } from './games/pandur/state';
import { HandjassSetup, type HandjassSetupValue } from './games/handjass/HandjassSetup';
import { HandjassTable } from './games/handjass/HandjassTable';
import { normalizeHandjass } from './games/handjass/state';
import { MolotowSetup, type MolotowSetupValue } from './games/molotow/MolotowSetup';
import { MolotowTable } from './games/molotow/MolotowTable';
import { normalizeMolotow } from './games/molotow/state';
import { SchellenSetup, type SchellenSetupValue } from './games/schellen/SchellenSetup';
import { SchellenTable } from './games/schellen/SchellenTable';
import { normalizeSchellen } from './games/schellen/state';
import { TschauSeppSetup, type TSSetupValue } from './games/tschausepp/TschauSeppSetup';
import { TschauSeppTable } from './games/tschausepp/TschauSeppTable';
import { normalizeTS } from './games/tschausepp/state';
import { ArschlochSetup, type ArSetupValue } from './games/arschloch/ArschlochSetup';
import { ArschlochTable } from './games/arschloch/ArschlochTable';
import { normalizeAr } from './games/arschloch/state';
import { HoseSetup, type HoseSetupValue } from './games/hoseabe/HoseSetup';
import { HoseTable } from './games/hoseabe/HoseTable';
import { normalizeHose } from './games/hoseabe/state';
import { ChratzeSetup, type ChSetupValue } from './games/chratze/ChratzeSetup';
import { ChratzeTable } from './games/chratze/ChratzeTable';
import { normalizeCh } from './games/chratze/state';
import { GameSession, listSaved, deleteSaved, type SavedGame } from './ui/session';
import { Online } from './online/Online';
import { loadSlot, normalizeCode } from './online/room';

function initialJoin(): string | null {
  const c = new URLSearchParams(location.search).get('join');
  return c ? normalizeCode(c) : null;
}

function loadCh(): ChSetupValue {
  try {
    const s = localStorage.getItem('jass.chratze.setup');
    if (s) { const v = JSON.parse(s) as ChSetupValue; return { style: v.style ?? 'de', config: normalizeCh(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeCh({}) };
}

function loadHose(): HoseSetupValue {
  try {
    const s = localStorage.getItem('jass.hose.setup');
    if (s) { const v = JSON.parse(s) as HoseSetupValue; return { style: v.style ?? 'de', config: normalizeHose(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeHose({}) };
}

function loadAr(): ArSetupValue {
  try {
    const s = localStorage.getItem('jass.arschloch.setup');
    if (s) { const v = JSON.parse(s) as ArSetupValue; return { style: v.style ?? 'de', config: normalizeAr(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeAr({}) };
}

function loadTS(): TSSetupValue {
  try {
    const s = localStorage.getItem('jass.tschausepp.setup');
    if (s) { const v = JSON.parse(s) as TSSetupValue; return { style: v.style ?? 'de', config: normalizeTS(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeTS({}) };
}

function loadSchellen(): SchellenSetupValue {
  try {
    const s = localStorage.getItem('jass.schellen.setup');
    if (s) { const v = JSON.parse(s) as SchellenSetupValue; return { style: v.style ?? 'de', config: normalizeSchellen(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeSchellen({}) };
}

function loadMolotow(): MolotowSetupValue {
  try {
    const s = localStorage.getItem('jass.molotow.setup');
    if (s) { const v = JSON.parse(s) as MolotowSetupValue; return { style: v.style ?? 'de', config: normalizeMolotow(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeMolotow({}) };
}

function loadHandjass(): HandjassSetupValue {
  try {
    const s = localStorage.getItem('jass.handjass.setup');
    if (s) { const v = JSON.parse(s) as HandjassSetupValue; return { style: v.style ?? 'de', config: normalizeHandjass(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeHandjass({}) };
}

function loadPandur(): PandurSetupValue {
  try {
    const s = localStorage.getItem('jass.pandur.setup');
    if (s) { const v = JSON.parse(s) as PandurSetupValue; return { style: v.style ?? 'de', config: normalizePandur(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizePandur({}) };
}

function loadSidi(): SidiSetupValue {
  try {
    const s = localStorage.getItem('jass.sidi.setup');
    if (s) { const v = JSON.parse(s) as SidiSetupValue; return { style: v.style ?? 'de', config: normalizeSidi(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeSidi({}) };
}

function loadBieter(): BieterSetupValue {
  try {
    const s = localStorage.getItem('jass.bieter.setup');
    if (s) { const v = JSON.parse(s) as BieterSetupValue; return { style: v.style ?? 'de', config: normalizeBieter(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeBieter({}) };
}

function loadDiff(): DiffSetupValue {
  try {
    const s = localStorage.getItem('jass.differenzler.setup');
    if (s) { const v = JSON.parse(s) as DiffSetupValue; return { style: v.style ?? 'de', config: normalizeDiff(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeDiff({}) };
}

function loadCoiffeur(): CoiffeurSetupValue {
  try {
    const s = localStorage.getItem('jass.coiffeur.setup');
    if (s) { const v = JSON.parse(s) as CoiffeurSetupValue; return { style: v.style ?? 'de', config: normalizeCoiffeur(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: normalizeCoiffeur({}) };
}

type Screen = { name: 'start' } | { name: 'cards' } | { name: 'online' } | { name: 'setup'; game: string } | { name: 'play'; game: string };

function loadSetup(): SetupValue {
  try {
    const s = localStorage.getItem('jass.schieber.setup');
    if (s) {
      const v = JSON.parse(s) as SetupValue;
      return { style: v.style ?? 'de', config: normalizeConfig(v.config ?? {}) };
    }
  } catch { /* ignore */ }
  return { style: 'de', config: DEFAULT_CONFIG };
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(() => (initialJoin() ? { name: 'online' } : location.hash === '#karten' ? { name: 'cards' } : { name: 'start' }));
  const [joinCode, setJoinCode] = useState<string | null>(initialJoin);
  const [setup, setSetup] = useState<SetupValue>(loadSetup);
  const [cSetup, setCSetup] = useState<CoiffeurSetupValue>(loadCoiffeur);
  const updateC = (v: CoiffeurSetupValue) => {
    setCSetup(v);
    try { localStorage.setItem('jass.coiffeur.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [dSetup, setDSetup] = useState<DiffSetupValue>(loadDiff);
  const updateD = (v: DiffSetupValue) => {
    setDSetup(v);
    try { localStorage.setItem('jass.differenzler.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [bSetup, setBSetup] = useState<BieterSetupValue>(loadBieter);
  const updateB = (v: BieterSetupValue) => {
    setBSetup(v);
    try { localStorage.setItem('jass.bieter.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [sSetup, setSSetup] = useState<SidiSetupValue>(loadSidi);
  const updateS = (v: SidiSetupValue) => {
    setSSetup(v);
    try { localStorage.setItem('jass.sidi.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [pSetup, setPSetup] = useState<PandurSetupValue>(loadPandur);
  const updateP = (v: PandurSetupValue) => {
    setPSetup(v);
    try { localStorage.setItem('jass.pandur.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [hSetup, setHSetup] = useState<HandjassSetupValue>(loadHandjass);
  const updateH = (v: HandjassSetupValue) => {
    setHSetup(v);
    try { localStorage.setItem('jass.handjass.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [chSetup, setChSetup] = useState<ChSetupValue>(loadCh);
  const updateCh = (v: ChSetupValue) => {
    setChSetup(v);
    try { localStorage.setItem('jass.chratze.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [hoSetup, setHoSetup] = useState<HoseSetupValue>(loadHose);
  const updateHo = (v: HoseSetupValue) => {
    setHoSetup(v);
    try { localStorage.setItem('jass.hose.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [arSetup, setArSetup] = useState<ArSetupValue>(loadAr);
  const updateAr = (v: ArSetupValue) => {
    setArSetup(v);
    try { localStorage.setItem('jass.arschloch.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [tsSetup, setTsSetup] = useState<TSSetupValue>(loadTS);
  const updateTs = (v: TSSetupValue) => {
    setTsSetup(v);
    try { localStorage.setItem('jass.tschausepp.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [scSetup, setScSetup] = useState<SchellenSetupValue>(loadSchellen);
  const updateSc = (v: SchellenSetupValue) => {
    setScSetup(v);
    try { localStorage.setItem('jass.schellen.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const [mSetup, setMSetup] = useState<MolotowSetupValue>(loadMolotow);
  const updateM = (v: MolotowSetupValue) => {
    setMSetup(v);
    try { localStorage.setItem('jass.molotow.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };
  const update = (v: SetupValue) => {
    setSetup(v);
    try { localStorage.setItem('jass.schieber.setup', JSON.stringify(v)); } catch { /* ignore */ }
  };

  // Saved games: resuming restores the game's settings, then starts the table from the saved state.
  const [saved, setSaved] = useState<SavedGame[]>(listSaved);
  const [resume, setResume] = useState<SavedGame | null>(null);
  const restore: Record<string, (style: SavedGame['style'], config: never) => void> = {
    schieber: (style, config) => update({ style, config }),
    coiffeur: (style, config) => updateC({ style, config }),
    differenzler: (style, config) => updateD({ style, config }),
    bieter: (style, config) => updateB({ style, config }),
    'sidi-barani': (style, config) => updateS({ style, config }),
    pandur: (style, config) => updateP({ style, config }),
    handjass: (style, config) => updateH({ style, config }),
    molotov: (style, config) => updateM({ style, config }),
    schellenjass: (style, config) => updateSc({ style, config }),
    'tschu-sepp': (style, config) => updateTs({ style, config }),
    arschloechle: (style, config) => updateAr({ style, config }),
    'hose-abe': (style, config) => updateHo({ style, config }),
    chratze: (style, config) => updateCh({ style, config }),
  };
  const resumeGame = (s: SavedGame) => {
    restore[s.game]?.(s.style, s.config as never);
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
      {screen.name === 'play' ? (
        <GameSession key={`${screen.game}-${resume?.savedAt ?? 'new'}`} game={screen.game} initial={resume?.game === screen.game ? resume.state : undefined} onSaved={goStart}>
          {render()}
        </GameSession>
      ) : render()}
    </>
  );

  function render() {
  if (screen.name === 'online') {
    const leave = () => {
      if (joinCode) { history.replaceState(null, '', location.pathname); setJoinCode(null); }
      setScreen({ name: 'start' });
    };
    return <Online joinCode={joinCode} onExit={leave} onRules={(game) => { leave(); setScreen({ name: 'setup', game }); }} />;
  }
  if (screen.name === 'cards') return <CardGallery onBack={() => { history.replaceState(null, '', ' '); setScreen({ name: 'start' }); }} />;
  if (screen.name === 'setup' && screen.game === 'chratze') {
    return <ChratzeSetup value={chSetup} onChange={updateCh} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'chratze' })} />;
  }
  if (screen.name === 'play' && screen.game === 'chratze') {
    return <ChratzeTable config={chSetup.config} style={chSetup.style} onExit={() => setScreen({ name: 'setup', game: 'chratze' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'hose-abe') {
    return <HoseSetup value={hoSetup} onChange={updateHo} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'hose-abe' })} />;
  }
  if (screen.name === 'play' && screen.game === 'hose-abe') {
    return <HoseTable config={hoSetup.config} style={hoSetup.style} onExit={() => setScreen({ name: 'setup', game: 'hose-abe' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'arschloechle') {
    return <ArschlochSetup value={arSetup} onChange={updateAr} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'arschloechle' })} />;
  }
  if (screen.name === 'play' && screen.game === 'arschloechle') {
    return <ArschlochTable config={arSetup.config} style={arSetup.style} onExit={() => setScreen({ name: 'setup', game: 'arschloechle' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'tschu-sepp') {
    return <TschauSeppSetup value={tsSetup} onChange={updateTs} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'tschu-sepp' })} />;
  }
  if (screen.name === 'play' && screen.game === 'tschu-sepp') {
    return <TschauSeppTable config={tsSetup.config} style={tsSetup.style} onExit={() => setScreen({ name: 'setup', game: 'tschu-sepp' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'schellenjass') {
    return <SchellenSetup value={scSetup} onChange={updateSc} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'schellenjass' })} />;
  }
  if (screen.name === 'play' && screen.game === 'schellenjass') {
    return <SchellenTable config={scSetup.config} style={scSetup.style} onExit={() => setScreen({ name: 'setup', game: 'schellenjass' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'molotov') {
    return <MolotowSetup value={mSetup} onChange={updateM} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'molotov' })} />;
  }
  if (screen.name === 'play' && screen.game === 'molotov') {
    return <MolotowTable config={mSetup.config} style={mSetup.style} onExit={() => setScreen({ name: 'setup', game: 'molotov' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'handjass') {
    return <HandjassSetup value={hSetup} onChange={updateH} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'handjass' })} />;
  }
  if (screen.name === 'play' && screen.game === 'handjass') {
    return <HandjassTable config={hSetup.config} style={hSetup.style} onExit={() => setScreen({ name: 'setup', game: 'handjass' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'pandur') {
    return <PandurSetup value={pSetup} onChange={updateP} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'pandur' })} />;
  }
  if (screen.name === 'play' && screen.game === 'pandur') {
    return <PandurTable config={pSetup.config} style={pSetup.style} onExit={() => setScreen({ name: 'setup', game: 'pandur' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'sidi-barani') {
    return <SidiSetup value={sSetup} onChange={updateS} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'sidi-barani' })} />;
  }
  if (screen.name === 'play' && screen.game === 'sidi-barani') {
    return <SidiTable config={sSetup.config} style={sSetup.style} onExit={() => setScreen({ name: 'setup', game: 'sidi-barani' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'bieter') {
    return <BieterSetup value={bSetup} onChange={updateB} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'bieter' })} />;
  }
  if (screen.name === 'play' && screen.game === 'bieter') {
    return <BieterTable config={bSetup.config} style={bSetup.style} onExit={() => setScreen({ name: 'setup', game: 'bieter' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'differenzler') {
    return <DiffSetup value={dSetup} onChange={updateD} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'differenzler' })} />;
  }
  if (screen.name === 'play' && screen.game === 'differenzler') {
    return <DiffTable config={dSetup.config} style={dSetup.style} onExit={() => setScreen({ name: 'setup', game: 'differenzler' })} />;
  }
  if (screen.name === 'setup' && screen.game === 'coiffeur') {
    return <CoiffeurSetup value={cSetup} onChange={updateC} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: 'coiffeur' })} />;
  }
  if (screen.name === 'play' && screen.game === 'coiffeur') {
    return <CoiffeurTable config={cSetup.config} style={cSetup.style} onExit={() => setScreen({ name: 'setup', game: 'coiffeur' })} />;
  }
  if (screen.name === 'setup') {
    return <SchieberSetup value={setup} onChange={update} onBack={() => setScreen({ name: 'start' })} onStart={() => setScreen({ name: 'play', game: screen.game })} />;
  }
  if (screen.name === 'play') {
    return <SchieberTable config={setup.config} style={setup.style} onExit={() => setScreen({ name: 'setup', game: screen.game })} />;
  }
  return <StartScreen onSelect={(id) => { setResume(null); setScreen({ name: 'setup', game: id }); }} onCards={() => setScreen({ name: 'cards' })} onOnline={() => setScreen({ name: 'online' })} onlineResume={!!loadSlot()} saved={saved} onResume={resumeGame} onDelete={(id) => { deleteSaved(id); setSaved(listSaved()); }} />;
  }
}
