import { named } from '../../ui/playerNames';
import { useGameState } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { cardName } from '../../core/cards';
import type { Play } from '../schieber/rules';
import { weisLabel } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { legalFor } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { POS, TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import type { HandjassConfig, HandjassGame } from './state';
import { decideDrop, decideSwap, handjassActor, localOfSeat, localPoints, newHandjass, nextHandjassHand, playHandjassCard, seatOfLocal, trumpMode } from './state';
import { aiDrop, aiHandjassCard, aiSwap } from './ai';

export function handjassNames(players: number): string[] {
  return named(players === 3 ? ['Du', 'Rechts', 'Links'] : ['Du', 'Rechts', 'Gegenüber', 'Links']);
}

function simulateRest(g0: HandjassGame): HandjassGame {
  let g = g0;
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 5000) {
    if (g.phase === 'handEnd') { g = nextHandjassHand(g); continue; }
    if (g.phase === 'swap') g = decideSwap(g, aiSwap());
    else if (g.phase === 'drop') g = decideDrop(g, aiDrop(g, 2));
    else g = playHandjassCard(g, aiHandjassCard(g, 2));
  }
  return g;
}

export function HandjassTable({ config, style, onExit }: { config: HandjassConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<HandjassGame>(config, style, () => newHandjass(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [watching, setWatching] = useState(false);
  const timers = useRef<number[]>([]);
  const P = config.players;
  const NAMES = handjassNames(P);
  const positions = P === 3 ? ['bottom', 'right', 'left'] : POS;
  const level = (seat: number) => config.aiLevel[seat - 1] ?? 2;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const bubble = (seat: number, text: string, ms = 2000) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };

  const doSwap = (game: HandjassGame, swap: boolean) => {
    if (swap) bubble(game.swapSeat!, 'Ich tausche die 6');
    setG(decideSwap(game, swap));
  };
  const doDrop = (game: HandjassGame, drop: boolean) => {
    const s = game.order[game.dropTurn];
    bubble(s, drop ? 'Ich steige aus' : 'Ich spiele');
    setG(decideDrop(game, drop));
  };
  const doPlay = (game: HandjassGame, c: Card) => {
    const before = game.hs!.tricks.length;
    const p = seatOfLocal(game, game.hs!.turn);
    const ng = playHandjassCard(game, c);
    if (ng.stoeckScored && !game.stoeckScored) bubble(p, 'Stöck!');
    const after = ng.hs!.tricks.length;
    if (after > before) {
      if (after === 1) {
        for (const d of ng.weisDecl) if (d.weis.length) bubble(seatOfLocal(ng, d.player), d.weis.map(weisLabel).join(' + ') + (d.player === ng.weisWinner ? ' ✓' : ''), 3000);
      }
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
  };

  const meOut = g.finished.includes(0) && g.phase !== 'gameOver';
  useEffect(() => {
    if (pause) return;
    if (meOut && !watching) return;
    if (g.phase === 'handEnd' && meOut) {
      const t = window.setTimeout(() => setG(nextHandjassHand(g)), 1500);
      return () => clearTimeout(t);
    }
    const a = handjassActor(g);
    if (a === null || a === 0) return;
    const t = window.setTimeout(() => {
      if (g.phase === 'swap') doSwap(g, aiSwap());
      else if (g.phase === 'drop') doDrop(g, aiDrop(g, level(a)));
      else if (g.phase === 'play') doPlay(g, aiHandjassCard(g, level(a)));
    }, g.phase === 'play' ? 550 : 750);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause, watching]);

  const hs = g.hs;
  const myLocal = localOfSeat(g, 0);
  const legal = useMemo(() => (hs && g.phase === 'play' && !pause && myLocal >= 0 && hs.turn === myLocal ? legalFor(hs) : []), [hs, g.phase, pause, myLocal]);
  const toSeats = (plays: Play[]) => plays.map((p) => ({ ...p, player: seatOfLocal(g, p.player) }));
  const trickPlays: Play[] = showLast && g.lastTrick ? toSeats(g.lastTrick.plays) : pause ? toSeats(pause.plays) : hs && g.phase === 'play' ? toSeats(hs.trick) : [];
  const pts = hs && g.phase === 'play' ? localPoints(g) : null;
  const last = g.results[g.results.length - 1];
  const mode = trumpMode(g.turned);
  const status = (s: number) => (g.finished.includes(s) ? 'fertig' : (g.phase === 'play' || g.phase === 'drop') && g.dropped[s] ? 'ausgestiegen' : null);
  const myHand = g.dropped[0] && g.phase === 'play' ? [] : g.hands[0] ?? [];

  const center = g.phase === 'swap' || g.phase === 'drop' ? (
    <>
      <CardView card={g.turned} style={style} width={50} />
      <div className="bid-log">{g.turnedOwner !== null ? `Trumpf (gehört ${NAMES[g.turnedOwner]})` : 'Trumpf (aufgedeckt)'}</div>
    </>
  ) : null;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score many" onClick={() => setShowBoard(true)}>
          {NAMES.map((nm, s) => <span key={s} className={`team ${s === 0 ? 'us' : ''}`}>{nm} <b>{g.strokes[s]}</b></span>)}
          <span className="goal">/{config.target}</span>
        </div>
        <ModeBadge mode={mode} style={style} />
      </div>

      <TableBody
        style={style}
        positions={positions}
        handSizes={Array.from({ length: P }, (_, s) => (g.phase === 'play' && !g.playing.includes(s) ? 0 : g.hands[s]?.length ?? 0))}
        myHand={myHand}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={pause ? null : handjassActor(g)}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause && g.phase === 'play'}
        onShowLast={setShowLast}
        center={center}
        seatLabel={(s) => (
          <>
            {NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            {pts && localOfSeat(g, s) >= 0 && <span className="chip light">{pts[localOfSeat(g, s)]} P.</span>}
            {g.dealer === s && <span className="chip light">Geber</span>}
            {status(s) && <span className="chip">{status(s)}</span>}
          </>
        )}
        handPoints={pts && <>Unter {config.potatoLimit} Punkten gibt es eine Kartoffel</>}
        myInfo={
          <>
            {pts && myLocal >= 0 && <span className="chip light">Deine Punkte: {pts[myLocal]}</span>}
            {g.dealer === 0 && <span className="chip light">Geber</span>}
            {status(0) && <span className="chip">{status(0)}</span>}
            {g.phase === 'play' && hs && hs.tricks.length === 0 && myLocal >= 0 && g.weisDecl[myLocal]?.weis.length > 0 && (
              <span className="chip weis">Dein Weis: {g.weisDecl[myLocal].weis.map((w) => `${weisLabel(w)} (${w.points})`).join(', ')}</span>
            )}
          </>
        }
      />

      {g.phase === 'swap' && g.swapSeat === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>Du hast die Trumpf-6</h3>
            <div className="trump-show"><CardView card={g.turned} style={style} width={44} /> {cardName(g.turned, style)}</div>
            <p className="muted">Willst du deine 6 gegen die aufgedeckte Karte tauschen?</p>
            <button className="primary" onClick={() => doSwap(g, true)}>Tauschen</button>
            <button className="secondary" onClick={() => doSwap(g, false)}>Behalten</button>
          </div>
        </div>
      )}

      {g.phase === 'drop' && g.order[g.dropTurn] === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>Spielst du mit?</h3>
            <div className="trump-show">Trumpf: <ModeBadge mode={mode} style={style} /></div>
            <p className="muted">
              {g.order.slice(0, g.dropTurn).filter((s) => g.dropped[s]).map((s) => NAMES[s]).join(', ') || 'Noch niemand'} ist ausgestiegen.
              Wer aussteigt, bekommt weder Strich noch Kartoffel.
            </p>
            <button className="primary" onClick={() => doDrop(g, false)}>Mitspielen</button>
            <button className="secondary" onClick={() => doDrop(g, true)}>Aussteigen</button>
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && last && !meOut && (
        <div className="modal">
          <div className="panel">
            <h3>Runde {g.results.length}</h3>
            {last.walkover !== null && <p className="muted">Alle anderen sind ausgestiegen: {NAMES[last.walkover]} bekommt 2 Striche.</p>}
            <ResultTable g={g} names={NAMES} />
            <button className="primary" onClick={() => setG(nextHandjassHand(g))}>Nächste Runde</button>
          </div>
        </div>
      )}

      {meOut && !watching && (
        <div className="modal">
          <div className="panel">
            <h3>Du hast {config.target} Striche – Rang {g.finished.indexOf(0) + 1} 🏆</h3>
            <p className="muted">Die anderen spielen weiter, bis der Verlierer feststeht.</p>
            <button className="primary" onClick={() => setG(simulateRest(g))}>Auswerten</button>
            <button className="secondary" onClick={() => setWatching(true)}>Zuschauen</button>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{g.finished[g.finished.length - 1] === 0 ? 'Verloren – du bist Letzter' : g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>
            <table className="result">
              <thead><tr><th>Rang</th><th>Spieler</th><th>Striche</th></tr></thead>
              <tbody>{g.finished.map((s, i) => <tr key={s}><td>{i + 1}</td><td>{NAMES[s]}</td><td>{g.strokes[s]}</td></tr>)}</tbody>
            </table>
            <button className="primary" onClick={() => { setG(newHandjass(config)); setBubbles({}); setWatching(false); }}>Neue Partie</button>
            <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel (Striche)</h3>
            <table className="result">
              <thead><tr><th>#</th>{NAMES.map((nm) => <th key={nm}>{nm}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => (
                  <tr key={i}><td>{i + 1}</td>{r.strokes.map((v, s) => <td key={s}>{r.playing.includes(s) ? (v > 0 ? `+${v}` : v < 0 ? '🥔' : '0') : '–'}</td>)}</tr>
                ))}
                <tr className="sum"><td>Total</td>{g.strokes.map((v, s) => <td key={s}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultTable({ g, names }: { g: HandjassGame; names: string[] }) {
  const r = g.results[g.results.length - 1];
  return (
    <table className="result">
      <thead><tr><th></th><th>Punkte</th><th>Strich</th><th>Total</th></tr></thead>
      <tbody>
        {names.map((nm, s) => (
          <tr key={s}>
            <td>{nm}</td>
            <td>{r.playing.includes(s) && r.walkover === null ? r.points[s] : g.finished.includes(s) && !r.playing.includes(s) ? '' : r.walkover === null ? 'ausgestiegen' : ''}</td>
            <td>{r.strokes[s] > 0 ? `+${r.strokes[s]}` : r.strokes[s] < 0 ? '🥔 −1' : ''}</td>
            <td>{g.strokes[s]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
