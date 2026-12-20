import { named } from '../../ui/playerNames';
import { useGameState } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { SUIT_NAMES } from '../../core/cards';
import type { Play } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { POS, TableBody } from '../../ui/TableBody';
import type { MolotowConfig, MolotowGame } from './state';
import { molotowLegal, newMolotow, nextMolotowHand, playMolotowCard, roundPoints, trumpOf } from './state';
import { aiMolotowCard } from './ai';

export function molotowNames(p: number): string[] {
  switch (p) {
    case 3: return named(['Du', 'Rechts', 'Links']);
    case 5: return named(['Du', 'Rechts', 'Oben rechts', 'Oben links', 'Links']);
    case 6: return named(['Du', 'Rechts', 'Oben rechts', 'Gegenüber', 'Oben links', 'Links']);
    default: return named(['Du', 'Rechts', 'Gegenüber', 'Links']);
  }
}
function positionsFor(p: number): string[] {
  switch (p) {
    case 3: return ['bottom', 'right', 'left'];
    case 5: return ['bottom', 'right', 'topright', 'topleft', 'left'];
    case 6: return ['bottom', 'right', 'topright', 'top', 'topleft', 'left'];
    default: return POS;
  }
}

export function MolotowTable({ config, style, onExit }: { config: MolotowConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<MolotowGame>(config, style, () => newMolotow(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const timers = useRef<number[]>([]);
  const P = config.players;
  const NAMES = molotowNames(P);
  const level = (seat: number) => config.aiLevel[seat - 1] ?? 2;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const bubble = (seat: number, text: string, ms = 2200) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };

  // announce weis (minus) at the start of a round
  useEffect(() => {
    if (g.phase === 'play' && g.hs.tricks.length === 0 && g.hs.trick.length === 0) {
      if (!config.striche) g.weis.forEach((w, p) => { if (w > 0) bubble(p, `Weis −${w}`, 2600); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.handNo]);

  const doPlay = (game: MolotowGame, c: Card) => {
    const before = game.hs.tricks.length;
    const ng = playMolotowCard(game, c);
    if (ng.trumpSetter !== null && game.trumpSetter === null) bubble(ng.trumpSetter, `Trumpf: ${SUIT_NAMES[style][trumpOf(ng.hs)!]}`, 2600);
    if (ng.stoeckPlayer !== null && game.stoeckPlayer === null) timers.current.push(window.setTimeout(() => bubble(ng.stoeckPlayer!, 'Stöck −20'), 1400));
    if (ng.hs.tricks.length > before) {
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
  };

  useEffect(() => {
    if (pause || g.phase !== 'play') return;
    const a = g.hs.turn;
    if (a === 0) return;
    const t = window.setTimeout(() => doPlay(g, aiMolotowCard(g, level(a))), 550);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  const hs = g.hs;
  const legal = useMemo(() => (g.phase === 'play' && !pause && hs.turn === 0 ? molotowLegal(hs) : []), [hs, g.phase, pause]);
  const trickPlays: Play[] = showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : g.phase === 'play' ? hs.trick : [];
  const rp = roundPoints(g);
  const last = g.results[g.results.length - 1];
  const S = config.striche;
  const best = S ? Math.max(...g.scores) : Math.min(...g.scores);
  const ranking = Array.from({ length: P }, (_, i) => i).sort((a, b) => (S ? g.scores[b] - g.scores[a] : g.scores[a] - g.scores[b]));

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Du <b>{g.scores[0]}</b>{S ? ' Str.' : ''}</span>
          <span className="sep">Runde {Math.min(g.results.length + (g.phase === 'play' ? 1 : 0), config.rounds)}/{config.rounds} · Bester {best}</span>
        </div>
        <ModeBadge mode={hs.mode} style={style} />
      </div>

      <TableBody
        style={style}
        positions={positionsFor(P)}
        handSizes={hs.hands.map((h) => h.length)}
        myHand={hs.hands[0]}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={pause || g.phase !== 'play' ? null : hs.turn}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause && g.phase === 'play'}
        onShowLast={setShowLast}
        seatLabel={(s) => (
          <>
            {NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            <span className="chip light">{rp.raw[s]} P.</span>
            {g.dealer === s && <span className="chip light">Geber</span>}
          </>
        )}
        handPoints={g.phase === 'play' && (hs.mode.kind === 'obenabe' ? <>Noch kein Trumpf – wer nicht bedienen kann, bestimmt ihn</> : <>Wenig Punkte sind gut</>)}
        myInfo={
          <>
            <span className="chip light">Deine Punkte: {rp.raw[0]}</span>
            {g.weis[0] > 0 && <span className="chip weis">Weis −{g.weis[0]}</span>}
            {g.dealer === 0 && <span className="chip light">Geber</span>}
          </>
        }
      />

      {(g.phase === 'handEnd' || g.phase === 'gameOver') && !pause && last && (
        <div className="modal">
          <div className="panel">
            {g.phase === 'gameOver' && <h3>{g.winners!.includes(0) ? 'Gewonnen! 🏆' : `Rang ${ranking.indexOf(0) + 1}`}</h3>}
            <h3>Runde {g.results.length} {last.trump ? `· Trumpf ${SUIT_NAMES[style][last.trump]}` : '· ohne Trumpf'}</h3>
            <table className="result small">
              <thead><tr><th></th><th>Stiche</th>{config.tischweis && <th>Tisch</th>}<th>Weis</th><th>Stöck</th><th>{S ? 'Striche' : 'Runde'}</th><th>Total</th></tr></thead>
              <tbody>
                {NAMES.map((n, i) => (
                  <tr key={n}><td>{n}</td><td>{last.tricks[i]}</td>{config.tischweis && <td>{last.tischweis[i] ? `+${last.tischweis[i]}` : ''}</td>}<td>{last.weis[i] ? `−${last.weis[i]}` : ''}</td><td>{last.stoeck[i] ? `−${last.stoeck[i]}` : ''}</td><td>{last.total[i]}</td><td>{g.scores[i]}</td></tr>
                ))}
              </tbody>
            </table>
            {g.phase === 'handEnd' ? (
              <button className="primary" onClick={() => setG(nextMolotowHand(g))}>Nächste Runde</button>
            ) : (
              <>
                <button className="primary" onClick={() => { setG(newMolotow(config)); setBubbles({}); }}>Neue Partie</button>
                <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
              </>
            )}
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>{S ? 'Tafel (Striche, viel ist gut)' : 'Tafel (wenig ist gut)'}</h3>
            <table className="result small">
              <thead><tr><th>#</th>{NAMES.map((n) => <th key={n}>{n}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => <tr key={i}><td>{i + 1}</td>{r.total.map((v, j) => <td key={j}>{v}</td>)}</tr>)}
                <tr className="sum"><td>Total</td>{g.scores.map((v, j) => <td key={j}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
