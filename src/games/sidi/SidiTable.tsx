import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameState } from '../../ui/session';
import type { Card, DeckStyle } from '../../core/cards';
import type { Mode, Play } from '../schieber/rules';
import { legalCards, teamOf, weisLabel } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { effMode } from '../schieber/state';
import { LEVEL_NAMES, SEAT_NAMES, modeLabel } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { TableBody } from '../../ui/TableBody';
import type { BidAction, SidiConfig, SidiGame } from './state';
import { bidAmounts, canDouble, newSidi, nextSidiHand, playSidiCard, sidiActor, sidiBid, sidiCardPoints, sidiKontern, sidiModes } from './state';
import { aiSidiBid, aiSidiCard, aiSidiKontern } from './ai';

const factorLabel = (f: number) => (f === 4 ? ' · gekontert ×4' : f === 2 ? ' · gedoppelt ×2' : '');

export function SidiTable({ config, style, onExit }: { config: SidiConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<SidiGame>(config, style, () => newSidi(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [amount, setAmount] = useState(config.minBid);
  const [mode, setMode] = useState<Mode>(sidiModes(config)[0]);
  const timers = useRef<number[]>([]);
  const level = (seat: number) => config.aiLevel[seat - 1];
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const bubble = (seat: number, text: string, ms = 2200) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };

  const doBid = (game: SidiGame, a: BidAction) => {
    const p = game.bidTurn;
    bubble(p, a.type === 'pass' ? 'fort' : a.type === 'double' ? 'Doppelt!' : `${a.bid.amount} ${modeLabel(a.bid.mode, style)}`, 2000);
    const ng = sidiBid(game, a);
    if (ng.phase === 'bid' && ng.bidLog.length === 0) bubble(ng.forehand, 'Niemand bietet – neu geben', 2000);
    setG(ng);
  };

  const doKontern = (game: SidiGame, k: boolean) => {
    bubble(game.declarer!, k ? 'Kontra!' : 'Kein Kontra', 1800);
    setG(sidiKontern(game, k));
  };

  const doPlay = (game: SidiGame, c: Card) => {
    const before = game.hs!.tricks.length;
    const p = game.hs!.turn;
    const ng = playSidiCard(game, c);
    if (ng.stoeckScored && !game.stoeckScored) bubble(p, 'Stöck!');
    if (ng.hs!.tricks.length > before) {
      if (ng.hs!.tricks.length === 1 && ng.weisDecl.length) {
        for (const d of ng.weisDecl) if (d.weis.length) bubble(d.player, d.weis.map(weisLabel).join(' + ') + (teamOf(d.player) === ng.weisWinnerTeam ? ' ✓' : ''), 3200);
      }
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
  };

  useEffect(() => {
    if (pause) return;
    const a = sidiActor(g);
    if (a === null || a === 0) return;
    const t = window.setTimeout(() => {
      if (g.phase === 'bid') doBid(g, aiSidiBid(g, level(a)));
      else if (g.phase === 'kontern') doKontern(g, aiSidiKontern(g, level(a)));
      else if (g.phase === 'play') doPlay(g, aiSidiCard(g, level(a)));
    }, g.phase === 'play' ? 550 : 850);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  // keep the bid amount within the legal range
  const amounts = g.phase === 'bid' ? bidAmounts(g) : [];
  useEffect(() => {
    if (amounts.length && !amounts.includes(amount)) setAmount(amounts[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);

  const hs = g.hs;
  const legal = useMemo(() => (hs && hs.turn === 0 && g.phase === 'play' && !pause ? legalCards(hs.hands[0], hs.trick, effMode(hs)) : []), [hs, g.phase, pause]);
  const trickPlays: Play[] = showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : hs && g.phase === 'play' ? hs.trick : [];
  const myHand = hs && g.phase === 'play' ? hs.hands[0] : g.hands[0];
  const last = g.results[g.results.length - 1];
  const contract = g.high && g.declarer !== null ? `${g.high.amount} ${modeLabel(g.high.mode, style)} (${SEAT_NAMES[g.declarer]})${factorLabel(g.factor)}` : null;
  const ai = amounts.indexOf(amount);
  const myWeis = g.phase === 'play' && hs && hs.tricks.length === 0 && config.weis ? g.weisDecl.find((d) => d.player === 0)?.weis ?? [] : [];

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Wir <b>{g.scores[0]}</b></span>
          <span className="sep">/ {config.target}</span>
          <span className="team them">Gegner <b>{g.scores[1]}</b></span>
        </div>
        {g.phase === 'play' && g.high ? <ModeBadge mode={g.high.mode} style={style} /> : <span className="mode-badge">Reizen</span>}
      </div>

      <TableBody
        style={style}
        handSizes={[0, 1, 2, 3].map((p) => (hs && g.phase === 'play' ? hs.hands[p].length : 9))}
        myHand={myHand}
        legal={legal}
        onPlay={(c) => doPlay(g, c)}
        trickPlays={trickPlays}
        activeSeat={pause ? null : sidiActor(g)}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause && g.phase === 'play'}
        onShowLast={setShowLast}
        center={g.phase === 'bid' || g.phase === 'kontern' ? <div className="bid-log">{contract ? `Höchstes Gebot: ${contract}` : 'Noch kein Gebot'}</div> : null}
        seatLabel={(p) => (
          <>
            {SEAT_NAMES[p]} <small>{LEVEL_NAMES[level(p)]}</small>
            {g.declarer === p && g.phase === 'play' && <span className="chip">Gebot</span>}
            {g.dealer === p && <span className="chip light">Geber</span>}
          </>
        )}
        handPoints={hs && g.phase === 'play' && (
          <>Gebot {contract} · Wir {sidiCardPoints(hs, config.matchTotal).pts[0]} · Gegner {sidiCardPoints(hs, config.matchTotal).pts[1]}</>
        )}
        myInfo={
          <>
            {g.declarer === 0 && g.phase === 'play' && <span className="chip">Gebot</span>}
            {g.dealer === 0 && <span className="chip light">Geber</span>}
            {myWeis.length > 0 && <span className="chip weis">Dein Weis: {myWeis.map((w) => `${weisLabel(w)} (${w.points})`).join(', ')}</span>}
          </>
        }
      />

      {g.phase === 'bid' && g.bidTurn === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>{contract ? `Höchstes Gebot: ${contract}` : 'Du beginnst zu reizen'}</h3>
            {amounts.length > 0 && (
              <>
                <div className="predict-row">
                  <button className="secondary sm" disabled={ai <= 0} onClick={() => setAmount(amounts[Math.max(0, ai - 1)])}>−{config.bidStep}</button>
                  <div className="num big bid-amount">{amount}</div>
                  <button className="secondary sm" disabled={ai >= amounts.length - 1} onClick={() => setAmount(amounts[Math.min(amounts.length - 1, ai + 1)])}>+{config.bidStep}</button>
                </div>
                {amount === config.matchTotal && <p className="muted">Höchstes Gebot: Match</p>}
                <div className="mode-grid">
                  {sidiModes(config).map((m) => (
                    <button key={JSON.stringify(m)} className={JSON.stringify(m) === JSON.stringify(mode) ? 'on' : ''} onClick={() => setMode(m)}><ModeBadge mode={m} style={style} /></button>
                  ))}
                </div>
                <button className="primary" onClick={() => doBid(g, { type: 'bid', bid: { amount, mode } })}>Bieten: {amount} {modeLabel(mode, style)}</button>
              </>
            )}
            {canDouble(g) && <button className="secondary" onClick={() => doBid(g, { type: 'double' })}>Doppeln (×2)</button>}
            <button className="secondary" onClick={() => doBid(g, { type: 'pass' })}>Fort (passen)</button>
          </div>
        </div>
      )}

      {g.phase === 'kontern' && g.declarer === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>{SEAT_NAMES[g.doubler!]} doppelt dein Gebot</h3>
            <p className="muted">Dein Gebot {g.high!.amount} {modeLabel(g.high!.mode, style)} zählt jetzt doppelt. Mit Kontra zählt es vierfach.</p>
            <button className="primary" onClick={() => doKontern(g, true)}>Kontra (×4)</button>
            <button className="secondary" onClick={() => doKontern(g, false)}>Weiter mit ×2</button>
          </div>
        </div>
      )}

      {(g.phase === 'handEnd' || g.phase === 'gameOver') && !pause && last && (
        <div className="modal">
          <div className="panel">
            {g.phase === 'gameOver' && <h3>{g.winner === 0 ? 'Gewonnen! 🏆' : 'Verloren'}</h3>}
            <h3>Spiel {g.results.length}: {last.bid} <ModeBadge mode={last.mode} style={style} /></h3>
            <p className="muted">
              Gebot von {SEAT_NAMES[last.declarer]}{factorLabel(last.factor)}: {last.made ? 'erfüllt ✓' : 'nicht erfüllt ✗'} ({last.cardPoints[teamOf(last.declarer)]} Punkte)
            </p>
            <table className="result">
              <thead><tr><th></th><th>Wir</th><th>Gegner</th></tr></thead>
              <tbody>
                <tr><td>Stiche</td><td>{last.cardPoints[0]}</td><td>{last.cardPoints[1]}</td></tr>
                <tr><td>Weis</td><td>{last.weis[0]}</td><td>{last.weis[1]}</td></tr>
                <tr><td>Stöck</td><td>{last.stoeck[0]}</td><td>{last.stoeck[1]}</td></tr>
                <tr><td>Gebot</td><td>{last.bonus[0]}</td><td>{last.bonus[1]}</td></tr>
                <tr className="sum"><td>Geschrieben</td><td>{last.total[0]}</td><td>{last.total[1]}</td></tr>
                <tr className="sum"><td>Total</td><td>{g.scores[0]}</td><td>{g.scores[1]}</td></tr>
              </tbody>
            </table>
            {last.match !== null && <p className="match">{last.match === 0 ? 'Match! 🎉' : 'Die Gegner machen Match.'}</p>}
            {g.phase === 'handEnd' ? (
              <button className="primary" onClick={() => setG(nextSidiHand(g))}>Nächstes Spiel</button>
            ) : (
              <>
                <button className="primary" onClick={() => { setG(newSidi(config)); setBubbles({}); }}>Neue Partie</button>
                <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
              </>
            )}
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel</h3>
            <table className="result">
              <thead><tr><th>#</th><th>Gebot</th><th>Wir</th><th>Gegner</th></tr></thead>
              <tbody>
                {g.results.map((r, i) => (
                  <tr key={i}><td>{i + 1}</td><td>{r.bid} <ModeBadge mode={r.mode} style={style} /> {r.made ? '✓' : '✗'}{r.factor > 1 ? ` ×${r.factor}` : ''}</td><td>{r.total[0]}</td><td>{r.total[1]}</td></tr>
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
