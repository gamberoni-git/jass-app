import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameState } from '../../ui/session';
import type { Card, DeckStyle } from '../../core/cards';
import { TableBody } from '../../ui/TableBody';
import { SuitIcon } from '../../ui/SuitIcon';
import type { Mode, Play } from './rules';
import { legalCards, weisLabel, teamOf } from './rules';
import type { CompletedTrick, SchieberConfig, SchieberGame } from './state';
import { chooseMode, chooseSlalomStart, newGame, nextHand, playCard, push, trumpDecider, multiplier, configModes, effMode } from './state';
import { aiChooseCard, aiChooseTrump, aiChooseSlalomStart } from './ai';
import { LEVEL_NAMES, SEAT_NAMES, modeLabel } from './labels';


export function ModeBadge({ mode, style }: { mode: Mode; style: DeckStyle }) {
  return (
    <span className="mode-badge">
      {mode.kind === 'trump' ? <SuitIcon suit={mode.suit} style={style} size={22} /> : <span className="arrow">{({ obenabe: '▲', undenufe: '▼', slalom: '⇅', misere: '∅', coiffeur: '✂' } as const)[mode.kind]}</span>}
      {modeLabel(mode, style)}
    </span>
  );
}

export function SchieberTable({ config, style, onExit }: { config: SchieberConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<SchieberGame>(config, style, () => newGame(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showScore, setShowScore] = useState(false);
  const timers = useRef<number[]>([]);

  const level = (seat: number) => config.aiLevel[seat - 1];

  const bubble = (seat: number, text: string, ms = 2200) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    const t = window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms);
    timers.current.push(t);
  };

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const doPlay = (game: SchieberGame, card: Card) => {
    const before = game.hs!.tricks.length;
    const p = game.hs!.turn;
    const ng = playCard(game, card);
    if (ng.stoeckScored && !game.stoeckScored) bubble(p, 'Stöck!');
    if (ng.hs!.tricks.length > before) {
      if (ng.hs!.tricks.length === 1 && ng.weisResolved && ng.config.weis) {
        for (const d of ng.weisDecl) if (d.weis.length) bubble(d.player, d.weis.map(weisLabel).join(' + ') + (teamOf(d.player) === ng.weisWinnerTeam ? ' ✓' : ''), 3200);
      }
      setPause(ng.lastTrick);
      const t = window.setTimeout(() => setPause(null), 1300);
      timers.current.push(t);
    }
    setG(ng);
  };

  const doChoose = (game: SchieberGame, d: { type: 'push' } | { type: 'mode'; mode: Mode }) => {
    const seat = trumpDecider(game);
    if (d.type === 'push') {
      bubble(seat, 'Ich schiebe');
      setG(push(game));
    } else {
      bubble(seat, modeLabel(d.mode, style));
      setG(chooseMode(game, d.mode));
    }
  };

  const doSlalomStart = (game: SchieberGame, start: 'obenabe' | 'undenufe') => {
    bubble(game.forehand, start === 'obenabe' ? 'Slalom: zuerst Obenabe' : 'Slalom: zuerst Undenufe');
    setG(chooseSlalomStart(game, start));
  };

  // Drive computer players
  useEffect(() => {
    if (pause) return;
    if (g.phase === 'trump') {
      const seat = trumpDecider(g);
      if (seat === 0) return;
      const t = window.setTimeout(() => doChoose(g, aiChooseTrump(g, level(seat))), 700);
      return () => clearTimeout(t);
    }
    if (g.phase === 'slalomStart') {
      if (g.forehand === 0) return;
      const t = window.setTimeout(() => doSlalomStart(g, aiChooseSlalomStart(g, level(g.forehand))), 700);
      return () => clearTimeout(t);
    }
    if (g.phase === 'play') {
      const seat = g.hs!.turn;
      if (seat === 0) return;
      const t = window.setTimeout(() => doPlay(g, aiChooseCard(g, level(seat))), 550);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  const hs = g.hs;
  const myHand = hs ? hs.hands[0] : g.dealtHands[0];
  const legal = useMemo(
    () => (hs && hs.turn === 0 && g.phase === 'play' && !pause ? legalCards(hs.hands[0], hs.trick, effMode(hs)) : []),
    [hs, g.phase, pause],
  );
  const trickPlays: Play[] = showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : hs ? hs.trick : [];
  const handSize = (p: number) => (hs ? hs.hands[p].length : 9);
  const myTurnTrump = g.phase === 'trump' && trumpDecider(g) === 0;
  const myWeis = g.phase === 'play' && hs && hs.tricks.length === 0 && config.weis ? g.weisDecl.find((d) => d.player === 0)?.weis ?? [] : [];
  const lastResult = g.results[g.results.length - 1];

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowScore(true)}>
          <span className="team us">Wir <b>{g.scores[0]}</b></span>
          <span className="sep">{config.endBy === 'points' ? `/ ${config.target}` : `Runde ${Math.min(g.results.length + (g.phase === 'handEnd' || g.phase === 'gameOver' ? 0 : 1), config.rounds)}/${config.rounds}`}</span>
          <span className="team them">Gegner <b>{g.scores[1]}</b></span>
        </div>
        {hs ? <ModeBadge mode={hs.mode} style={style} /> : <span className="mode-badge">Trumpf?</span>}
      </div>

      <TableBody
        style={style}
        handSizes={[0, 1, 2, 3].map(handSize)}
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
            {g.phase === 'play' && g.chooser === p && <span className="chip">Trumpf</span>}
            {g.forehand === p && <span className="chip light">Vorhand</span>}
          </>
        )}
        handPoints={hs && (
          <>
            Dieses Spiel: Wir {hs.points[0]} · Gegner {hs.points[1]}
            {multiplier(hs.mode, config.multipliers) !== 1 && <> · ×{multiplier(hs.mode, config.multipliers)}</>}
            {hs.mode.kind === 'slalom' && hs.tricks.length < 9 && <> · Stich {hs.tricks.length + 1}: {effMode(hs).kind === 'obenabe' ? 'Obenabe ▲' : 'Undenufe ▼'}</>}
            {hs.mode.kind === 'misere' && <> · Misère: du schreibst die Punkte der Gegner</>}
          </>
        )}
        myInfo={
          <>
            {g.chooser === 0 && g.phase === 'play' && <span className="chip">Trumpf</span>}
            {g.forehand === 0 && <span className="chip light">Vorhand</span>}
            {myWeis.length > 0 && <span className="chip weis">Dein Weis: {myWeis.map((w) => `${weisLabel(w)} (${w.points})`).join(', ')}</span>}
          </>
        }
      />

      {myTurnTrump && (
        <div className="modal">
          <div className="panel">
            <h3>{g.pushed ? 'Dein Partner hat geschoben – wähle Trumpf' : 'Wähle Trumpf'}</h3>
            <div className="mode-grid">
              {configModes(config).map((m) => (
                <button key={JSON.stringify(m)} onClick={() => doChoose(g, { type: 'mode', mode: m })}>
                  <ModeBadge mode={m} style={style} />
                  {multiplier(m, config.multipliers) !== 1 && <small>×{multiplier(m, config.multipliers)}</small>}
                </button>
              ))}
            </div>
            {!g.pushed && <button className="secondary" onClick={() => doChoose(g, { type: 'push' })}>Schieben</button>}
          </div>
        </div>
      )}

      {g.phase === 'slalomStart' && g.forehand === 0 && (
        <div className="modal">
          <div className="panel">
            <h3>Slalom: womit beginnst du?</h3>
            <p className="muted">{g.chooser === 0 ? 'Du spielst aus und bestimmst die Richtung des ersten Stichs.' : `${SEAT_NAMES[g.chooser!]} hat Slalom gewählt. Du spielst aus und bestimmst die Richtung des ersten Stichs.`}</p>
            <div className="mode-grid">
              <button onClick={() => doSlalomStart(g, 'obenabe')}><ModeBadge mode={{ kind: 'obenabe' }} style={style} /></button>
              <button onClick={() => doSlalomStart(g, 'undenufe')}><ModeBadge mode={{ kind: 'undenufe' }} style={style} /></button>
            </div>
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && lastResult && (
        <div className="modal">
          <div className="panel">
            <h3>Spiel {g.results.length}: <ModeBadge mode={lastResult.mode} style={style} /></h3>
            <p className="muted">Trumpf von {SEAT_NAMES[lastResult.chooser]}{lastResult.pushed ? ' (geschoben)' : ''}{lastResult.multiplier !== 1 ? ` · ×${lastResult.multiplier}` : ''}</p>
            <table className="result">
              <thead><tr><th></th><th>Wir</th><th>Gegner</th></tr></thead>
              <tbody>
                <tr><td>{lastResult.mode.kind === 'misere' ? 'Stiche (Misère, getauscht)' : 'Stiche'}</td><td>{lastResult.trickPoints[0]}</td><td>{lastResult.trickPoints[1]}</td></tr>
                <tr><td>Weis</td><td>{lastResult.weisPoints[0]}</td><td>{lastResult.weisPoints[1]}</td></tr>
                <tr><td>Stöck</td><td>{lastResult.stoeckPoints[0]}</td><td>{lastResult.stoeckPoints[1]}</td></tr>
                <tr className="sum"><td>Geschrieben</td><td>{lastResult.total[0]}</td><td>{lastResult.total[1]}</td></tr>
                <tr className="sum"><td>Total</td><td>{g.scores[0]}</td><td>{g.scores[1]}</td></tr>
              </tbody>
            </table>
            {lastResult.match !== null && <p className="match">{lastResult.match === 0 ? 'Match! 🎉' : 'Die Gegner machen Match.'}</p>}
            <button className="primary" onClick={() => setG(nextHand(g))}>Nächstes Spiel</button>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{g.winner === 0 ? 'Gewonnen! 🏆' : g.winner === -1 ? 'Unentschieden' : 'Verloren'}</h3>
            <p>Wir {g.scores[0]} : {g.scores[1]} Gegner</p>
            <button className="primary" onClick={() => { setG(newGame(config)); setBubbles({}); }}>Neue Partie</button>
            <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
          </div>
        </div>
      )}

      {showScore && (
        <div className="modal" onClick={() => setShowScore(false)}>
          <div className="panel">
            <h3>Tafel</h3>
            <table className="result">
              <thead><tr><th>#</th><th>Trumpf</th><th>Wir</th><th>Gegner</th></tr></thead>
              <tbody>
                {g.results.map((r, i) => (
                  <tr key={i}><td>{i + 1}</td><td><ModeBadge mode={r.mode} style={style} /></td><td>{r.total[0]}</td><td>{r.total[1]}</td></tr>
                ))}
                <tr className="sum"><td></td><td>Total</td><td>{g.scores[0]}</td><td>{g.scores[1]}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
