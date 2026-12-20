import { named } from '../../ui/playerNames';
import { useGameState } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import type { Play } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { POS, TableBody } from '../../ui/TableBody';
import { SuitIcon } from '../../ui/SuitIcon';
import type { SchellenConfig, SchellenGame } from './state';
import { aliveSeats, newSchellen, nextSchellenHand, playSchellenCard, schellenLegal, schellenOf } from './state';
import { aiSchellenCard } from './ai';

export function schellenNames(p: number): string[] {
  switch (p) {
    case 3: return named(['Du', 'Rechts', 'Links']);
    case 5: return named(['Du', 'Rechts', 'Oben rechts', 'Oben links', 'Links']);
    default: return named(['Du', 'Rechts', 'Gegenüber', 'Links']);
  }
}
function positionsFor(p: number): string[] {
  switch (p) {
    case 3: return ['bottom', 'right', 'left'];
    case 5: return ['bottom', 'right', 'topright', 'topleft', 'left'];
    default: return POS;
  }
}

function simulateRest(g0: SchellenGame): SchellenGame {
  let g = g0;
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 20000) {
    if (g.phase === 'handEnd') { g = nextSchellenHand(g); continue; }
    g = playSchellenCard(g, aiSchellenCard(g, 2));
  }
  return g;
}

export function SchellenTable({ config: cfg0, style, onExit }: { config: SchellenConfig; style: DeckStyle; onExit: () => void }) {
  const config = useMemo(() => ({ ...cfg0, penalty: style === 'fr' ? 'R' as const : 'S' as const }), [cfg0, style]);
  const [g, setG] = useGameState<SchellenGame>(cfg0, style, () => newSchellen(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [watching, setWatching] = useState(false);
  const timers = useRef<number[]>([]);
  const P = config.players;
  const NAMES = schellenNames(P);
  const strich = config.endBy === 'striche';
  const S1 = style === 'de' ? 'Schelle' : 'Herz';
  const SN = style === 'de' ? 'Schellen' : 'Herz';
  const level = (seat: number) => config.aiLevel[seat - 1] ?? 2;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const bubble = (seat: number, text: string, ms = 2200) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };

  const doPlay = (game: SchellenGame, c: Card) => {
    const before = game.hs.tricks.length;
    const ng = playSchellenCard(game, c);
    if (ng.hs.tricks.length > before) {
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
      const r = ng.results.length > game.results.length ? ng.results[ng.results.length - 1] : null;
      if (r && r.turi !== null) bubble(r.turi, 'Turi!', 3000);
    }
    setG(ng);
  };

  const meIdx = g.active.indexOf(0);
  const meOut = strich && g.finished.includes(0) && g.phase !== 'gameOver';

  useEffect(() => {
    if (pause || g.phase !== 'play') return;
    const a = g.hs.turn;
    if (a === meIdx) return;
    if (meOut && !watching) return;
    const t = window.setTimeout(() => doPlay(g, aiSchellenCard(g, level(g.active[a]))), meOut ? 400 : 550);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause, watching]);

  useEffect(() => {
    if (meOut && watching && g.phase === 'handEnd' && !pause) {
      const t = window.setTimeout(() => setG(nextSchellenHand(g)), 1800);
      return () => clearTimeout(t);
    }
  }, [g, meOut, watching, pause]);

  const hs = g.hs;
  const legal = useMemo(() => (g.phase === 'play' && !pause && meIdx >= 0 && hs.turn === meIdx ? schellenLegal(hs, config) : []), [hs, g.phase, pause, meIdx, config]);
  const toSeat = (ps: Play[]) => ps.map((p) => ({ ...p, player: g.active[p.player] }));
  const trickPlays: Play[] = showLast && g.lastTrick ? toSeat(g.lastTrick.plays) : pause ? toSeat(pause.plays) : g.phase === 'play' ? toSeat(hs.trick) : [];
  const counts = schellenOf(hs, config.penalty);
  const countOf = (s: number) => { const l = g.active.indexOf(s); return l >= 0 ? counts[l] : null; };
  const last = g.results[g.results.length - 1];
  const out = (s: number) => strich && g.finished.includes(s);
  const alive = aliveSeats(g);
  const roundLabel = config.endBy === 'rounds' ? `Runde ${Math.min(g.results.length + (g.phase === 'play' ? 1 : 0), config.rounds)}/${config.rounds}`
    : config.endBy === 'points' ? `Bis ${config.pointLimit}` : `Raus bei ${config.strokeTarget} Strichen`;
  const icon = <SuitIcon suit={config.penalty} style={style} size={14} />;
  const ranking = g.phase === 'gameOver' ? g.finished : [];
  const lostSeat = strich && g.phase === 'gameOver' ? g.finished[g.finished.length - 1] : null;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Du <b>{g.scores[0]}</b>{strich ? ' Str.' : ''}</span>
          <span className="sep">{roundLabel}</span>
        </div>
        <ModeBadge mode={{ kind: 'obenabe' }} style={style} />
      </div>

      <TableBody
        style={style}
        positions={positionsFor(P)}
        handSizes={Array.from({ length: P }, (_, s) => { const l = g.active.indexOf(s); return l >= 0 && g.phase === 'play' ? hs.hands[l].length : 0; })}
        myHand={meIdx >= 0 ? hs.hands[meIdx] : []}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={pause || g.phase !== 'play' ? null : g.active[hs.turn]}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause && g.phase === 'play'}
        onShowLast={setShowLast}
        seatLabel={(s) => (
          <>
            {NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            {countOf(s) !== null && <span className="chip light">{icon} {countOf(s)}</span>}
            <span className="chip light">{g.scores[s]}{strich ? ' Str.' : ' P.'}</span>
            {out(s) && <span className="chip">raus</span>}
          </>
        )}
        handPoints={g.phase === 'play' && meIdx >= 0 && <>Jede {S1} im Stich = 1 Punkt · wenig ist gut</>}
        myInfo={
          meIdx >= 0 ? (
            <>
              <span className="chip light">{icon} Diese Runde: {counts[meIdx]}</span>
              {g.dealer === 0 && <span className="chip light">Geber</span>}
            </>
          ) : <span className="chip light">Du bist raus</span>
        }
      />

      {(g.phase === 'handEnd' || g.phase === 'gameOver') && !pause && last && !(meOut && watching && g.phase === 'handEnd') && !(meOut && !watching) && (
        <div className="modal">
          <div className="panel">
            {g.phase === 'gameOver' && (
              <h3>{strich ? (lostSeat === 0 ? 'Verloren – du bist der Letzte' : 'Geschafft! 🏆') : ranking[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${ranking.indexOf(0) + 1}`}</h3>
            )}
            <h3>Runde {g.results.length}{last.turi !== null ? ` · Turi von ${NAMES[last.turi]}!` : ''}</h3>
            <table className="result small">
              <thead><tr><th></th><th>{SN}</th><th>{strich ? 'Striche' : 'Punkte'}</th><th>Total</th></tr></thead>
              <tbody>
                {NAMES.map((n, s) => last.active.includes(s) ? (
                  <tr key={n}><td>{n}</td><td>{last.schellen[s]}</td><td>{strich ? last.strokes[s] : last.points[s]}</td><td>{g.scores[s]}</td></tr>
                ) : (
                  <tr key={n} className="muted"><td>{n}</td><td colSpan={2}>raus</td><td>{g.scores[s]}</td></tr>
                ))}
              </tbody>
            </table>
            {g.phase === 'gameOver' && (
              <table className="result small">
                <thead><tr><th>Rang</th><th>Spieler</th><th>{strich ? 'Striche' : 'Punkte'}</th></tr></thead>
                <tbody>{ranking.map((s, i) => <tr key={s}><td>{i + 1}</td><td>{NAMES[s]}</td><td>{g.scores[s]}</td></tr>)}</tbody>
              </table>
            )}
            {g.phase === 'handEnd' ? (
              <button className="primary" onClick={() => setG(nextSchellenHand(g))}>Nächste Runde</button>
            ) : (
              <>
                <button className="primary" onClick={() => { setG(newSchellen(config)); setBubbles({}); setWatching(false); }}>Neue Partie</button>
                <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
              </>
            )}
          </div>
        </div>
      )}

      {meOut && !watching && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>Du hast {config.strokeTarget} Striche – du bist raus und sicher 🏆</h3>
            <p className="muted">Noch im Spiel: {alive.map((s) => NAMES[s]).join(', ')}. Der Letzte verliert.</p>
            <button className="primary" onClick={() => setG(simulateRest(g))}>Auswerten</button>
            <button className="secondary" onClick={() => setWatching(true)}>Zuschauen</button>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel {strich ? '(Striche, wer zuerst genug hat, ist raus)' : '(wenig ist gut)'}</h3>
            <table className="result small">
              <thead><tr><th>#</th>{NAMES.map((n) => <th key={n}>{n}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => <tr key={i}><td>{i + 1}</td>{NAMES.map((_, s) => <td key={s}>{r.active.includes(s) ? `${strich ? r.strokes[s] : r.points[s]}${r.turi === s ? ' T' : ''}` : '–'}</td>)}</tr>)}
                <tr className="sum"><td>Total</td>{g.scores.map((v, j) => <td key={j}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
