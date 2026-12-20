import { liveNames } from '../../ui/playerNames';
import { useGameState } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { cardName } from '../../core/cards';
import type { Play } from '../schieber/rules';
import { legalCards } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { effMode } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import type { DiffConfig, DiffGame } from './state';
import { newDifferenzler, nextDiffHand, playDiffCard, playerPoints, predict, predictor } from './state';
import { aiDiffCard, aiPredict } from './ai';

const NAMES = liveNames(['Du', 'Rechts', 'Gegenüber', 'Links']);

export function DiffTable({ config, style, onExit }: { config: DiffConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<DiffGame>(config, style, () => newDifferenzler(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [guess, setGuess] = useState(40);
  const timers = useRef<number[]>([]);
  const level = (seat: number) => config.aiLevel[seat - 1];
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const doPlay = (game: DiffGame, c: Card) => {
    const before = game.hs!.tricks.length;
    const ng = playDiffCard(game, c);
    if (ng.hs!.tricks.length > before) {
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
  };

  useEffect(() => {
    if (pause) return;
    if (g.phase === 'predict' && predictor(g) !== 0) {
      const t = window.setTimeout(() => setG(predict(g, aiPredict(g, level(predictor(g))))), 500);
      return () => clearTimeout(t);
    }
    if (g.phase === 'play' && g.hs!.turn !== 0) {
      const t = window.setTimeout(() => doPlay(g, aiDiffCard(g, level(g.hs!.turn))), 550);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  const hs = g.hs;
  const pts = playerPoints(g);
  const legal = useMemo(() => (hs && hs.turn === 0 && g.phase === 'play' && !pause ? legalCards(hs.hands[0], hs.trick, effMode(hs)) : []), [hs, g.phase, pause]);
  const trickPlays: Play[] = showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : hs && g.phase === 'play' ? hs.trick : [];
  const reveal = (p: number) => p === 0 || config.openPredictions || g.phase === 'handEnd' || g.phase === 'gameOver';
  const predLabel = (p: number) => (g.predictions[p] === null ? '…' : reveal(p) ? String(g.predictions[p]) : '✓');
  const last = g.results[g.results.length - 1];
  const ranking = [0, 1, 2, 3].sort((a, b) => g.penalties[a] - g.penalties[b]);

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Strafpunkte <b>{g.penalties[0]}</b></span>
          <span className="sep">Runde {Math.min(g.results.length + (g.phase === 'handEnd' || g.phase === 'gameOver' ? 0 : 1), config.rounds)}/{config.rounds}</span>
        </div>
        <ModeBadge mode={g.mode} style={style} />
      </div>

      <TableBody
        style={style}
        handSizes={[0, 1, 2, 3].map((p) => (hs ? hs.hands[p].length : 9))}
        myHand={g.dealtHands[0] && hs ? hs.hands[0] : []}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={hs && g.phase === 'play' && !pause ? hs.turn : g.phase === 'predict' ? predictor(g) : null}
        bubbles={{}}
        lastTrickButton={!!g.lastTrick && !pause}
        onShowLast={setShowLast}
        seatLabel={(p) => (
          <>
            {NAMES[p]} <small>{LEVEL_NAMES[level(p)]}</small>
            <span className="chip light">Ansage {predLabel(p)} · {pts[p]}</span>
            {g.dealer === p && <span className="chip">Geber</span>}
          </>
        )}
        handPoints={g.trumpCard && <span className="trump-card-note">Trumpf aufgedeckt: {cardName(g.trumpCard, style)} (bei {NAMES[g.dealer]})</span>}
        myInfo={
          <>
            <span className="chip light">Ansage {predLabel(0)} · gemacht {pts[0]}</span>
            {g.dealer === 0 && <span className="chip">Geber</span>}
          </>
        }
      />

      {g.phase === 'predict' && predictor(g) === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>Wie viele Punkte machst du?</h3>
            <div className="trump-show">
              Trumpf: <ModeBadge mode={g.mode} style={style} />
              {g.trumpCard && <CardView card={g.trumpCard} style={style} width={44} />}
            </div>
            {config.openPredictions && <p className="muted">Bisher: {[1, 2, 3].filter((p) => g.predictions[p] !== null).map((p) => `${NAMES[p]} ${g.predictions[p]}`).join(', ') || 'noch keine'}</p>}
            <div className="predict-row">
              <button className="secondary sm" onClick={() => setGuess((x) => Math.max(0, x - 5))}>−5</button>
              <input className="num big" type="number" min={0} max={157} value={guess} onChange={(e) => setGuess(Math.max(0, Math.min(257, Number(e.target.value) || 0)))} aria-label="Ansage" />
              <button className="secondary sm" onClick={() => setGuess((x) => Math.min(257, x + 5))}>+5</button>
            </div>
            <input type="range" min={0} max={157} value={Math.min(guess, 157)} onChange={(e) => setGuess(Number(e.target.value))} className="range" aria-label="Ansage Regler" />
            <button className="primary" onClick={() => setG(predict(g, guess))}>Ansagen</button>
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && last && (
        <div className="modal">
          <div className="panel">
            <h3>Runde {g.results.length}</h3>
            <ResultTable g={g} />
            <button className="primary" onClick={() => setG(nextDiffHand(g))}>Nächste Runde</button>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{g.winners!.includes(0) ? 'Gewonnen! 🏆' : `Gewonnen hat ${g.winners!.map((w) => NAMES[w]).join(' und ')}`}</h3>
            <table className="result">
              <thead><tr><th>Rang</th><th>Spieler</th><th>Strafpunkte</th></tr></thead>
              <tbody>{ranking.map((p, i) => <tr key={p}><td>{i + 1}</td><td>{NAMES[p]}</td><td>{g.penalties[p]}</td></tr>)}</tbody>
            </table>
            <button className="primary" onClick={() => setG(newDifferenzler(config))}>Neue Partie</button>
            <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel</h3>
            <table className="result">
              <thead><tr><th>#</th>{NAMES.map((n) => <th key={n}>{n}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => <tr key={i}><td>{i + 1}</td>{r.penalties.map((p, j) => <td key={j}>{p}</td>)}</tr>)}
                <tr className="sum"><td>Total</td>{g.penalties.map((p, j) => <td key={j}>{p}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultTable({ g }: { g: DiffGame }) {
  const r = g.results[g.results.length - 1];
  return (
    <table className="result">
      <thead><tr><th></th><th>Ansage</th><th>Gemacht</th><th>Diff.</th><th>Total</th></tr></thead>
      <tbody>
        {NAMES.map((n, i) => (
          <tr key={n}><td>{n}</td><td>{r.predictions[i]}</td><td>{r.points[i]}</td><td>{r.penalties[i]}</td><td>{g.penalties[i]}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
