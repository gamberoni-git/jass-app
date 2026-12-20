import { named } from '../../ui/playerNames';
import { useGameState } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import type { Mode, Play } from '../schieber/rules';
import { weisLabel } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { POS, TableBody } from '../../ui/TableBody';
import type { PBid, PandurConfig, PandurGame } from './state';
import {
  SPECIAL_NAMES, bidLabel, chooseTrump, legalSpecials, localOf, minNumBid, needsTrump, newPandur, nextPandurHand, pandurActor, pandurBid, pandurLegal,
  playPandurCard, seatOf, trumpOptions, writePoints,
} from './state';
import { aiPandurBid, aiPandurCard, aiPandurTrump } from './ai';

export function pandurNames(players: number): string[] {
  return named(players === 3 ? ['Du', 'Rechts', 'Links'] : ['Du', 'Rechts', 'Gegenüber', 'Links']);
}

/** Finish a game without UI (all computer players at level 2) – used when you are already out. */
function simulateRest(g0: PandurGame): PandurGame {
  let g = g0;
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 5000) {
    if (g.phase === 'handEnd') { g = nextPandurHand(g); continue; }
    if (g.phase === 'bid') g = pandurBid(g, aiPandurBid(g, 2));
    else if (g.phase === 'trump') g = chooseTrump(g, aiPandurTrump(g, 2));
    else g = playPandurCard(g, aiPandurCard(g, 2));
  }
  return g;
}

export function PandurTable({ config, style, onExit }: { config: PandurConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<PandurGame>(config, style, () => newPandur(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [num, setNum] = useState(config.minBid);
  const [watching, setWatching] = useState(false);
  const timers = useRef<number[]>([]);
  const P = config.players;
  const NAMES = pandurNames(P);
  const positions = P === 3 ? ['bottom', 'right', 'left'] : POS;
  const level = (seat: number) => config.aiLevel[seat - 1] ?? 2;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const bubble = (seat: number, text: string, ms = 2000) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };

  const doBid = (game: PandurGame, b: PBid | null) => {
    bubble(game.bidTurn, b ? bidLabel(b) : 'fort');
    const ng = pandurBid(game, b);
    if (ng.phase === 'bid' && ng.bidLog.length === 0 && game.bidLog.length > 0) bubble(game.bidTurn, 'Niemand bietet – neu geben');
    if (ng.phase === 'bid') setNum((x) => Math.max(x, minNumBid(ng)));
    setG(ng);
  };

  const doTrump = (game: PandurGame, m: Mode) => setG(chooseTrump(game, m));

  const doPlay = (game: PandurGame, c: Card) => {
    const before = game.hs!.tricks.length;
    const ng = playPandurCard(game, c);
    const after = ng.hs!.tricks.length;
    if (after > before) {
      if (after === 1 && ng.weisDecl.length) {
        for (const d of ng.weisDecl) if (d.weis.length) bubble(seatOf(ng, d.player), d.weis.map(weisLabel).join(' + '), 3000);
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
      const t = window.setTimeout(() => setG(nextPandurHand(g)), 1500);
      return () => clearTimeout(t);
    }
    const a = pandurActor(g);
    if (a === null || a === 0) return;
    const t = window.setTimeout(() => {
      if (g.phase === 'bid') doBid(g, aiPandurBid(g, level(a)));
      else if (g.phase === 'trump') doTrump(g, aiPandurTrump(g, level(a)));
      else if (g.phase === 'play') doPlay(g, aiPandurCard(g, level(a)));
    }, g.phase === 'play' ? 550 : 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause, watching]);

  const hs = g.hs;
  const myLocal = localOf(g, 0);
  const legal = useMemo(
    () => (hs && g.phase === 'play' && !pause && myLocal >= 0 && hs.turn === myLocal ? pandurLegal(hs, g.high!) : []),
    [hs, g.phase, g.high, pause, myLocal],
  );
  const toSeats = (plays: Play[]) => plays.map((p) => ({ ...p, player: seatOf(g, p.player) }));
  const trickPlays: Play[] = showLast && g.lastTrick ? toSeats(g.lastTrick.plays) : pause ? toSeats(pause.plays) : hs && g.phase === 'play' ? toSeats(hs.trick) : [];
  const last = g.results[g.results.length - 1];
  const contract = g.high && g.highBidder !== null ? `${bidLabel(g.high)} (${NAMES[g.highBidder]})` : null;
  const sitsOut = (s: number) => !g.active.includes(s);
  const minN = g.phase === 'bid' ? minNumBid(g) : config.minBid;
  const n = Math.max(num, minN);
  const declPts = hs && g.high?.kind === 'num' ? hs.points[0] + (g.weisResolved ? g.weisCounts : 0) + (g.stoeck && hs.tricks.length === hs.totalTricks ? g.stoeck : 0) : null;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score many" onClick={() => setShowBoard(true)}>
          {NAMES.map((nm, s) => <span key={s} className={`team ${s === 0 ? 'us' : ''}`}>{nm} <b>{g.scores[s]}</b></span>)}
          <span className="goal">/{config.target}</span>
        </div>
        {g.mode && g.phase === 'play' ? <ModeBadge mode={g.mode} style={style} /> : <span className="mode-badge">{g.phase === 'bid' ? 'Steigern' : 'Trumpf?'}</span>}
      </div>

      <TableBody
        style={style}
        positions={positions}
        handSizes={Array.from({ length: P }, (_, s) => g.hands[s]?.length ?? 0)}
        myHand={g.hands[0] ?? []}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={pause ? null : pandurActor(g)}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause && g.phase === 'play'}
        onShowLast={setShowLast}
        center={g.phase === 'bid' ? <div className="bid-log">{contract ? `Höchstes Gebot: ${contract}` : 'Noch kein Gebot'}</div> : null}
        seatLabel={(s) => (
          <>
            {NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            {g.declarer === s && g.phase === 'play' && <span className="chip">Übernehmer</span>}
            {g.dealer === s && <span className="chip light">{sitsOut(s) ? 'Geber, setzt aus' : 'Geber'}</span>}
            {g.finished.includes(s) && <span className="chip weis">Ziel ✓</span>}
          </>
        )}
        handPoints={hs && g.phase === 'play' && g.high && (
          <>Gebot {contract}{declPts !== null ? ` · Übernehmer ${declPts}` : ''}{g.high.kind !== 'num' ? ` · Stiche Übernehmer ${hs.tricks.filter((t) => hs.teams[t.winner] === 0).length}` : ''}</>
        )}
        myInfo={
          <>
            {g.declarer === 0 && g.phase === 'play' && <span className="chip">Übernehmer</span>}
            {g.dealer === 0 && <span className="chip light">{sitsOut(0) ? 'Du gibst und setzt aus' : 'Geber'}</span>}
            {g.phase === 'play' && hs && hs.tricks.length === 0 && myLocal >= 0 && g.weisDecl[myLocal]?.weis.length > 0 && (
              <span className="chip weis">Dein Weis: {g.weisDecl[myLocal].weis.map((w) => `${weisLabel(w)} (${w.points})`).join(', ')}</span>
            )}
          </>
        }
      />

      {g.phase === 'bid' && g.bidTurn === 0 && !pause && (
        <div className="modal low">
          <div className="panel">
            <h3>{contract ? `Höchstes Gebot: ${contract}` : 'Du beginnst zu steigern'}</h3>
            <p className="muted">Zahlengebote zählen Stiche, Weis und Stöck. Schreibpunkte: {writePoints({ kind: 'num', n })}</p>
            <div className="predict-row">
              <button className="secondary sm" disabled={n - config.bidStep < minN} onClick={() => setNum(Math.max(minN, n - config.bidStep))}>−{config.bidStep}</button>
              <input className="num big" type="number" min={minN} value={n} onChange={(e) => setNum(Math.max(minN, Number(e.target.value) || minN))} aria-label="Gebot" />
              <button className="secondary sm" onClick={() => setNum(n + config.bidStep)}>+{config.bidStep}</button>
            </div>
            <button className="primary" onClick={() => doBid(g, { kind: 'num', n })}>Bieten {n}</button>
            <div className="mode-grid">
              {legalSpecials(g).map((s) => (
                <button key={s} onClick={() => doBid(g, { kind: s })}>{SPECIAL_NAMES[s]} <small>{writePoints({ kind: s })} P.</small></button>
              ))}
            </div>
            <button className="secondary" onClick={() => doBid(g, null)}>Fort (aussteigen)</button>
          </div>
        </div>
      )}

      {g.phase === 'trump' && g.declarer === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>Du übernimmst mit {bidLabel(g.high!)}. Wähle Trumpf</h3>
            {g.high!.kind !== 'num' && <p className="muted">Du spielst mit dieser Farbe aus. {g.high!.kind === 'misereMit' ? 'Du darfst keinen Stich machen.' : 'Du musst alle Stiche machen.'}</p>}
            <div className="mode-grid">
              {trumpOptions(g).map((m) => <button key={JSON.stringify(m)} onClick={() => doTrump(g, m)}><ModeBadge mode={m} style={style} /></button>)}
            </div>
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && last && !meOut && (
        <div className="modal">
          <div className="panel">
            <h3>Runde {g.results.length}: {bidLabel(last.bid)} {needsTrump(last.bid) && <ModeBadge mode={last.mode} style={style} />}</h3>
            <p className="muted">
              {NAMES[last.declarer]} {last.made ? 'schafft' : 'verfehlt'} das Gebot
              {last.bid.kind === 'num' ? ` (${last.points} Punkte${last.weis || last.stoeck ? `, davon Weis ${last.weis}, Stöck ${last.stoeck}` : ''})` : ` (${last.tricksTaken} Stiche)`}.
            </p>
            <Board g={g} names={NAMES} />
            <button className="primary" onClick={() => setG(nextPandurHand(g))}>Nächste Runde</button>
          </div>
        </div>
      )}

      {meOut && !watching && (
        <div className="modal">
          <div className="panel">
            <h3>Du hast {config.target} erreicht – Rang {g.finished.indexOf(0) + 1} 🏆</h3>
            <p className="muted">Die anderen spielen um die übrigen Ränge.</p>
            <button className="primary" onClick={() => setG(simulateRest(g))}>Restliche Ränge auswerten</button>
            <button className="secondary" onClick={() => setWatching(true)}>Zuschauen</button>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>
            <table className="result">
              <thead><tr><th>Rang</th><th>Spieler</th><th>Punkte</th></tr></thead>
              <tbody>{g.finished.map((s, i) => <tr key={s}><td>{i + 1}</td><td>{NAMES[s]}</td><td>{g.scores[s]}</td></tr>)}</tbody>
            </table>
            <button className="primary" onClick={() => { setG(newPandur(config)); setBubbles({}); setWatching(false); setNum(config.minBid); }}>Neue Partie</button>
            <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel</h3>
            <table className="result">
              <thead><tr><th>#</th><th>Gebot</th>{NAMES.map((nm) => <th key={nm}>{nm}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => (
                  <tr key={i}><td>{i + 1}</td><td>{bidLabel(r.bid)} {r.made ? '✓' : '✗'}</td>{r.write.map((w, s) => <td key={s}>{w || ''}</td>)}</tr>
                ))}
                <tr className="sum"><td></td><td>Total</td>{g.scores.map((v, s) => <td key={s}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Board({ g, names }: { g: PandurGame; names: string[] }) {
  const r = g.results[g.results.length - 1];
  return (
    <table className="result">
      <thead><tr><th></th><th>Geschrieben</th><th>Total</th></tr></thead>
      <tbody>
        {names.map((nm, s) => <tr key={s}><td>{nm}</td><td>{r.write[s] ? `+${r.write[s]}` : ''}</td><td>{g.scores[s]} / {g.config.target}</td></tr>)}
      </tbody>
    </table>
  );
}
