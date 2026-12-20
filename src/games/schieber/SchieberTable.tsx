import { useMemo, useState, type ReactNode } from 'react';
import type { DeckStyle } from '../../core/cards';
import { useResumedState, useSaveSnapshot } from '../../ui/session';
import { TableBody } from '../../ui/TableBody';
import { SuitIcon } from '../../ui/SuitIcon';
import type { Mode, Play } from './rules';
import { legalCards, weisLabel } from './rules';
import type { AiLevel, CompletedTrick, SchieberConfig, SchieberGame } from './state';
import { trumpDecider, multiplier, configModes, effMode } from './state';
import { useSchieberEngine, type SchieberAction } from './engine';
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
  const initial = useResumedState<SchieberGame>();
  const { g, pause, bubbles, act } = useSchieberEngine({ config, style, isBot: (s) => s !== 0, level: (s) => config.aiLevel[s - 1], initial });
  useSaveSnapshot(config, style, g);
  return (
    <SchieberView
      g={g} me={0} names={SEAT_NAMES} levelOf={(s) => (s === 0 ? null : config.aiLevel[s - 1])}
      style={style} pause={pause} bubbles={bubbles} act={(a) => act(0, a)} onExit={onExit}
    />
  );
}

export interface OnlineExtras {
  /** line above the table (room code, who is offline …) */
  banner?: ReactNode;
  /** shown instead of the "next game" button after pressing it (waiting for others) */
  nextHint?: string | null;
  /** null: only the host can start a new game */
  onNewGame: (() => void) | null;
  onAbort: () => void;
}

/**
 * Schieber table seen from seat `me` (seats are rotated so that `me` sits at the bottom).
 * Used offline (me = 0) and online (host and guests).
 */
export function SchieberView(p: {
  g: SchieberGame; me: number; names: string[]; levelOf: (seat: number) => AiLevel | null;
  style: DeckStyle; pause: CompletedTrick | null; bubbles: Record<number, string>;
  act: (a: SchieberAction) => void; onExit: () => void; online?: OnlineExtras;
}) {
  const { g, me, style, pause, act, online } = p;
  const config = g.config;
  const [showLast, setShowLast] = useState(false);
  const [showScore, setShowScore] = useState(false);
  const [confirmAbort, setConfirmAbort] = useState(0);
  const rot = (seat: number) => (seat - me + 4) % 4;
  const real = (d: number) => (d + me) % 4;
  const nameOf = (seat: number) => (seat === me ? 'Du' : p.names[seat]);
  const my = me % 2; // my team
  const op = 1 - my;

  const hs = g.hs;
  const myHand = hs ? hs.hands[me] : g.dealtHands[me];
  const legal = useMemo(
    () => (hs && hs.turn === me && g.phase === 'play' && !pause ? legalCards(hs.hands[me], hs.trick, effMode(hs)) : []),
    [hs, g.phase, pause, me],
  );
  const trickPlays: Play[] = (showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : hs ? hs.trick : []).map((pl) => ({ ...pl, player: rot(pl.player) }));
  const handSize = (s: number) => (hs ? hs.hands[s].length : 9);
  const myTurnTrump = g.phase === 'trump' && trumpDecider(g) === me;
  const myWeis = g.phase === 'play' && hs && hs.tricks.length === 0 && config.weis ? g.weisDecl.find((d) => d.player === me)?.weis ?? [] : [];
  const lastResult = g.results[g.results.length - 1];
  const bubbles: Record<number, string> = {};
  for (const [s, t] of Object.entries(p.bubbles)) bubbles[rot(Number(s))] = t;
  const won = g.winner === my;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={online ? () => setConfirmAbort(1) : p.onExit}>✕</button>
        <div className="score" onClick={() => setShowScore(true)}>
          <span className="team us">Wir <b>{g.scores[my]}</b></span>
          <span className="sep">{config.endBy === 'points' ? `/ ${config.target}` : `Runde ${Math.min(g.results.length + (g.phase === 'handEnd' || g.phase === 'gameOver' ? 0 : 1), config.rounds)}/${config.rounds}`}</span>
          <span className="team them">Gegner <b>{g.scores[op]}</b></span>
        </div>
        {hs ? <ModeBadge mode={hs.mode} style={style} /> : <span className="mode-badge">Trumpf?</span>}
      </div>
      {online?.banner && <div className="online-banner">{online.banner}</div>}

      <TableBody
        style={style}
        handSizes={[0, 1, 2, 3].map((d) => handSize(real(d)))}
        myHand={myHand}
        legal={legal}
        onPlay={(c) => act({ type: 'play', card: c })}
        trickPlays={trickPlays}
        activeSeat={hs && g.phase === 'play' && !pause ? rot(hs.turn) : null}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause}
        onShowLast={setShowLast}
        seatLabel={(d) => {
          const s = real(d);
          const lvl = p.levelOf(s);
          return (
            <>
              {nameOf(s)} {lvl !== null && <small>{online ? `Computer · ${LEVEL_NAMES[lvl]}` : LEVEL_NAMES[lvl]}</small>}
              {g.phase === 'play' && g.chooser === s && <span className="chip">Trumpf</span>}
              {g.forehand === s && <span className="chip light">Vorhand</span>}
            </>
          );
        }}
        handPoints={hs && (
          <>
            Dieses Spiel: Wir {hs.points[my]} · Gegner {hs.points[op]}
            {multiplier(hs.mode, config.multipliers) !== 1 && <> · ×{multiplier(hs.mode, config.multipliers)}</>}
            {hs.mode.kind === 'slalom' && hs.tricks.length < 9 && <> · Stich {hs.tricks.length + 1}: {effMode(hs).kind === 'obenabe' ? 'Obenabe ▲' : 'Undenufe ▼'}</>}
            {hs.mode.kind === 'misere' && <> · Misère: du schreibst die Punkte der Gegner</>}
          </>
        )}
        myInfo={
          <>
            {g.chooser === me && g.phase === 'play' && <span className="chip">Trumpf</span>}
            {g.forehand === me && <span className="chip light">Vorhand</span>}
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
                <button key={JSON.stringify(m)} onClick={() => act({ type: 'mode', mode: m })}>
                  <ModeBadge mode={m} style={style} />
                  {multiplier(m, config.multipliers) !== 1 && <small>×{multiplier(m, config.multipliers)}</small>}
                </button>
              ))}
            </div>
            {!g.pushed && <button className="secondary" onClick={() => act({ type: 'push' })}>Schieben</button>}
          </div>
        </div>
      )}

      {g.phase === 'slalomStart' && g.forehand === me && (
        <div className="modal">
          <div className="panel">
            <h3>Slalom: womit beginnst du?</h3>
            <p className="muted">{g.chooser === me ? 'Du spielst aus und bestimmst die Richtung des ersten Stichs.' : `${nameOf(g.chooser!)} hat Slalom gewählt. Du spielst aus und bestimmst die Richtung des ersten Stichs.`}</p>
            <div className="mode-grid">
              <button onClick={() => act({ type: 'slalom', start: 'obenabe' })}><ModeBadge mode={{ kind: 'obenabe' }} style={style} /></button>
              <button onClick={() => act({ type: 'slalom', start: 'undenufe' })}><ModeBadge mode={{ kind: 'undenufe' }} style={style} /></button>
            </div>
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && lastResult && (
        <div className="modal">
          <div className="panel">
            <h3>Spiel {g.results.length}: <ModeBadge mode={lastResult.mode} style={style} /></h3>
            <p className="muted">Trumpf von {nameOf(lastResult.chooser)}{lastResult.pushed ? ' (geschoben)' : ''}{lastResult.multiplier !== 1 ? ` · ×${lastResult.multiplier}` : ''}</p>
            <table className="result">
              <thead><tr><th></th><th>Wir</th><th>Gegner</th></tr></thead>
              <tbody>
                <tr><td>{lastResult.mode.kind === 'misere' ? 'Stiche (Misère, getauscht)' : 'Stiche'}</td><td>{lastResult.trickPoints[my]}</td><td>{lastResult.trickPoints[op]}</td></tr>
                <tr><td>Weis</td><td>{lastResult.weisPoints[my]}</td><td>{lastResult.weisPoints[op]}</td></tr>
                <tr><td>Stöck</td><td>{lastResult.stoeckPoints[my]}</td><td>{lastResult.stoeckPoints[op]}</td></tr>
                <tr className="sum"><td>Geschrieben</td><td>{lastResult.total[my]}</td><td>{lastResult.total[op]}</td></tr>
                <tr className="sum"><td>Total</td><td>{g.scores[my]}</td><td>{g.scores[op]}</td></tr>
              </tbody>
            </table>
            {lastResult.match !== null && <p className="match">{lastResult.match === my ? 'Match! 🎉' : 'Die Gegner machen Match.'}</p>}
            {online?.nextHint ? <p className="muted">{online.nextHint}</p> : <button className="primary" onClick={() => act({ type: 'next' })}>Nächstes Spiel</button>}
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{won ? 'Gewonnen! 🏆' : g.winner === -1 ? 'Unentschieden' : 'Verloren'}</h3>
            <p>Wir {g.scores[my]} : {g.scores[op]} Gegner</p>
            {!online && <button className="primary" onClick={() => act({ type: 'restart' })}>Neue Partie</button>}
            {online?.onNewGame && <button className="primary" onClick={online.onNewGame}>Revanche</button>}
            {online && !online.onNewGame && <p className="muted">Der Gastgeber kann eine Revanche starten.</p>}
            <button className="secondary" onClick={p.onExit}>Zurück zum Menü</button>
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
                  <tr key={i}><td>{i + 1}</td><td><ModeBadge mode={r.mode} style={style} /></td><td>{r.total[my]}</td><td>{r.total[op]}</td></tr>
                ))}
                <tr className="sum"><td></td><td>Total</td><td>{g.scores[my]}</td><td>{g.scores[op]}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {online && confirmAbort > 0 && (
        <div className="modal">
          <div className="panel">
            <h3>{confirmAbort === 1 ? 'Tisch verlassen?' : 'Wirklich für alle abbrechen?'}</h3>
            <p className="muted">{confirmAbort === 1 ? 'Du kannst später über «Online spielen» weiterspielen. Oder die Partie für alle beenden.' : 'Die Partie endet für alle Spieler.'}</p>
            {confirmAbort === 1 && <button className="primary" onClick={p.onExit}>Pause – später weiterspielen</button>}
            {confirmAbort === 1 && <button className="secondary" onClick={() => setConfirmAbort(2)}>Partie abbrechen …</button>}
            {confirmAbort === 2 && <button className="primary danger" onClick={() => { setConfirmAbort(0); online.onAbort(); }}>Ja, für alle abbrechen</button>}
            <button className="secondary" onClick={() => setConfirmAbort(0)}>Weiterspielen</button>
          </div>
        </div>
      )}
    </div>
  );
}
