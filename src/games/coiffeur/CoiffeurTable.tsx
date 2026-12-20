import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameState } from '../../ui/session';
import type { Card, DeckStyle } from '../../core/cards';
import type { Mode, Play } from '../schieber/rules';
import { legalCards, teamOf } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { effMode } from '../schieber/state';
import { aiChooseCard } from '../schieber/ai';
import { LEVEL_NAMES, SEAT_NAMES, modeLabel } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { TableBody } from '../../ui/TableBody';
import type { CoiffeurConfig, CoiffeurGame, ColumnId } from './state';
import {
  activeColumns, announce, canPushCoiffeur, coiffeurDecider, columnModes, columnMult, newCoiffeur, nextCoiffeurHand,
  openColumns, playCoiffeurCard, pushCoiffeur, totals,
} from './state';
import { aiCoiffeurDecision } from './ai';
import { columnLabel } from './labels';

export function CoiffeurTable({ config, style, onExit }: { config: CoiffeurConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<CoiffeurGame>(config, style, () => newCoiffeur(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [jokerCol, setJokerCol] = useState<ColumnId | null>(null);
  const timers = useRef<number[]>([]);
  const level = (seat: number) => config.aiLevel[seat - 1];

  const bubble = (seat: number, text: string, ms = 2200) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const doPlay = (game: CoiffeurGame, card: Card) => {
    const before = game.hs!.tricks.length;
    const ng = playCoiffeurCard(game, card);
    if (ng.hs!.tricks.length > before) {
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
  };

  const doPush = (game: CoiffeurGame) => {
    bubble(coiffeurDecider(game), 'Ich schiebe');
    setG(pushCoiffeur(game));
  };
  const doAnnounce = (game: CoiffeurGame, column: ColumnId, mode: Mode) => {
    const p = coiffeurDecider(game);
    bubble(p, `${columnLabel(column, style)}${column.startsWith('joker') || column === 'slalom' || column === 'coiffeur' ? ': ' + modeLabel(mode, style) : ''} (×${columnMult(game, column)})`, 2600);
    setJokerCol(null);
    setG(announce(game, column, mode));
  };

  useEffect(() => {
    if (pause) return;
    if (g.phase === 'announce') {
      const seat = coiffeurDecider(g);
      if (seat === 0) return;
      const t = window.setTimeout(() => {
        const d = aiCoiffeurDecision(g, level(seat));
        if (d.type === 'push') doPush(g); else doAnnounce(g, d.column, d.mode);
      }, 750);
      return () => clearTimeout(t);
    }
    if (g.phase === 'play' && g.hs!.turn !== 0) {
      const t = window.setTimeout(() => doPlay(g, aiChooseCard(g, level(g.hs!.turn))), 550);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  const hs = g.hs;
  const myHand = hs ? hs.hands[0] : g.dealtHands[0];
  const legal = useMemo(() => (hs && hs.turn === 0 && g.phase === 'play' && !pause ? legalCards(hs.hands[0], hs.trick, effMode(hs)) : []), [hs, g.phase, pause]);
  const trickPlays: Play[] = showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : hs ? hs.trick : [];
  const [t0, t1] = totals(g);
  const myDecision = g.phase === 'announce' && coiffeurDecider(g) === 0;
  const myOpen = openColumns(g, 0);
  const last = g.results[g.results.length - 1];
  const cols = activeColumns(config);

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Wir <b>{t0}</b></span>
          <span className="sep">Tafel</span>
          <span className="team them">Gegner <b>{t1}</b></span>
        </div>
        {hs && g.column ? <span className="mode-badge-wrap"><ModeBadge mode={hs.mode} style={style} /><small> ×{columnMult(g, g.column)}</small></span> : <span className="mode-badge">Ansage?</span>}
      </div>

      <TableBody
        style={style}
        handSizes={[0, 1, 2, 3].map((p) => (hs ? hs.hands[p].length : 9))}
        myHand={myHand}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={hs && g.phase === 'play' && !pause ? hs.turn : null}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause}
        onShowLast={setShowLast}
        seatLabel={(p) => (
          <>
            {SEAT_NAMES[p]} <small>{LEVEL_NAMES[level(p)]}</small>
            {g.phase === 'play' && g.announcer === p && <span className="chip">Ansage</span>}
            {g.forehand === p && <span className="chip light">Vorhand</span>}
          </>
        )}
        handPoints={hs && g.announcer !== null && (
          <>
            {teamOf(g.announcer) === 0 ? 'Wir spielen' : 'Gegner spielen'} {columnLabel(g.column!, style)} · Stiche: Wir {hs.points[0]} · Gegner {hs.points[1]}
            {(hs.mode.kind === 'slalom' || hs.mode.kind === 'coiffeur') && hs.tricks.length < 9 && <> · Stich {hs.tricks.length + 1}: {effMode(hs).kind === 'obenabe' ? 'Obenabe ▲' : 'Undenufe ▼'}</>}
          </>
        )}
        myInfo={
          <>
            {g.phase === 'play' && g.announcer === 0 && <span className="chip">Ansage</span>}
            {g.forehand === 0 && <span className="chip light">Vorhand</span>}
          </>
        }
      />

      {myDecision && (
        <div className="modal">
          <div className="panel">
            <h3>{jokerCol ? `${columnLabel(jokerCol, style)}: was spielst du?` : canPushCoiffeur(g) ? 'Ansagen oder schieben' : 'Du musst ansagen'}</h3>
            {!jokerCol && g.pushes > 0 && <p className="muted">{canPushCoiffeur(g) ? `${g.pushes}× geschoben.` : 'Das Schieben ist einmal herum: du bist im Loch.'}</p>}
            {jokerCol ? (
              <div className="mode-grid">
                {columnModes(jokerCol).map((m) => (
                  <button key={JSON.stringify(m)} onClick={() => doAnnounce(g, jokerCol, m)}>
                    {m.kind === 'slalom' ? <span className="mode-badge">Slalom {m.start === 'obenabe' ? '▲ zuerst' : '▼ zuerst'}</span> : m.kind === 'coiffeur' ? <span className="mode-badge">{m.start === 'obenabe' ? '5 Obenabe, dann 4 Undenufe' : '5 Undenufe, dann 4 Obenabe'}</span> : <ModeBadge mode={m} style={style} />}
                  </button>
                ))}
                <button className="wide" onClick={() => setJokerCol(null)}>← zurück</button>
              </div>
            ) : (
              <div className="mode-grid">
                {myOpen.map((c) => {
                  const modes = columnModes(c.id);
                  return (
                    <button key={c.id} onClick={() => (modes.length === 1 ? doAnnounce(g, c.id, modes[0]) : setJokerCol(c.id))}>
                      {modes.length === 1 ? <ModeBadge mode={modes[0]} style={style} /> : <span className="mode-badge">{columnLabel(c.id, style)} …</span>}
                      <small>×{c.mult}</small>
                    </button>
                  );
                })}
              </div>
            )}
            {!jokerCol && canPushCoiffeur(g) && (
              <button className="secondary" onClick={() => doPush(g)}>Schieben an {SEAT_NAMES[g.oneTeamLeft ? 2 : 1]}</button>
            )}
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && last && (
        <div className="modal">
          <div className="panel">
            <h3>{last.team === 0 ? 'Wir' : 'Gegner'}: {columnLabel(last.column, style)} <ModeBadge mode={last.mode} style={style} /></h3>
            <p>
              {last.konter ? 'Konter-Match! Die Spalte wird mit 0 geschrieben.' : `${last.raw}${config.roundTens ? ' (Zehner)' : ''} × ${columnMult(g, last.column)} = ${last.written}`}
              {last.match && ' · Match!'}
            </p>
            <Board g={g} style={style} cols={cols} />
            <button className="primary" onClick={() => setG(nextCoiffeurHand(g))}>Nächstes Spiel</button>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{g.winner === 0 ? 'Gewonnen! 🏆' : g.winner === -1 ? 'Unentschieden' : 'Verloren'}</h3>
            <Board g={g} style={style} cols={cols} />
            <button className="primary" onClick={() => { setG(newCoiffeur(config)); setBubbles({}); }}>Neue Partie</button>
            <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel"><h3>Tafel</h3><Board g={g} style={style} cols={cols} /></div>
        </div>
      )}
    </div>
  );
}

function Board({ g, style, cols }: { g: CoiffeurGame; style: DeckStyle; cols: { id: ColumnId; mult: number }[] }) {
  const [a, b] = totals(g);
  const cell = (team: number, id: ColumnId) => {
    const v = g.board[team][id];
    return v === undefined ? <span className="muted">–</span> : v;
  };
  return (
    <table className="result">
      <thead><tr><th>Spalte</th><th>×</th><th>Wir</th><th>Gegner</th></tr></thead>
      <tbody>
        {cols.map((c) => (
          <tr key={c.id}><td>{columnLabel(c.id, style)}</td><td>{c.mult}</td><td>{cell(0, c.id)}</td><td>{cell(1, c.id)}</td></tr>
        ))}
        {(g.bonus[0] > 0 || g.bonus[1] > 0) && <tr><td>Konter-Bonus</td><td></td><td>{g.bonus[0]}</td><td>{g.bonus[1]}</td></tr>}
        <tr className="sum"><td>Total</td><td></td><td>{a}</td><td>{b}</td></tr>
      </tbody>
    </table>
  );
}
