import { liveNames } from '../../ui/playerNames';
import { useGameState } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { sameCard } from '../../core/cards';
import type { Mode, Play } from '../schieber/rules';
import { cardPoints, legalCards, weisLabel } from '../schieber/rules';
import type { CompletedTrick } from '../schieber/state';
import { effMode } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import type { BieterConfig, BieterGame } from './state';
import {
  MODES_R1, actor, chooseBieterMode, decideKing, discard, minNextBid, newBieter, nextBieterHand, placeBid, playBieterCard, sideOf, sideTrickPoints,
} from './state';
import { aiBid, aiBieterCard, aiChooseModeAndDiscards, aiKingPlays } from './ai';

const NAMES = liveNames(['Du', 'Rechts', 'Links']);
const POSITIONS = ['bottom', 'right', 'left'];

export function BieterTable({ config, style, onExit }: { config: BieterConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<BieterGame>(config, style, () => newBieter(config));
  const [pause, setPause] = useState<CompletedTrick | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [showLast, setShowLast] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [bidValue, setBidValue] = useState(config.minBid);
  const [sel, setSel] = useState<Card[]>([]);
  const timers = useRef<number[]>([]);
  const level = (seat: number) => config.aiLevel[seat - 1];
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const bubble = (seat: number, text: string, ms = 2200) => {
    setBubbles((b) => ({ ...b, [seat]: text }));
    timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[seat] === text) delete n[seat]; return n; }), ms));
  };

  const doBid = (game: BieterGame, amount: number | null) => {
    const p = game.bidTurn;
    bubble(p, amount === null ? 'fort' : String(amount), 1800);
    const ng = placeBid(game, amount);
    if (ng.phase === 'bid' && ng.bidLog.length === 0 && game.bidLog.length > 0) bubble(p, 'fort – niemand bietet, neu geben', 2200);
    if (ng.phase === 'bid') setBidValue(Math.max(bidValue, minNextBid(ng)));
    setG(ng);
  };

  const doMode = (game: BieterGame, mode: Mode, discards?: Card[]) => {
    const ng = chooseBieterMode(game, mode);
    setSel([]);
    setG(discards ? discard(ng, discards) : ng);
  };

  const doDecide = (game: BieterGame, play: boolean) => {
    bubble(game.king!, play ? 'Ich spiele' : 'Ich steige aus', 2000);
    setG(decideKing(game, play));
  };

  const doPlay = (game: BieterGame, c: Card) => {
    const before = game.hs!.tricks.length;
    const p = game.hs!.turn;
    const ng = playBieterCard(game, c);
    if (ng.stoeckScored && !game.stoeckScored) bubble(p, 'Stöck!');
    if (ng.hs!.tricks.length > before) {
      if (ng.hs!.tricks.length === 1 && ng.weisDecl.length) {
        for (const d of ng.weisDecl) if (d.weis.length) bubble(d.player, d.weis.map(weisLabel).join(' + ') + (sideOf(ng, d.player) === ng.weisSide ? ' ✓' : ''), 3200);
      }
      setPause(ng.lastTrick);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
  };

  // computer moves
  useEffect(() => {
    if (pause) return;
    const a = actor(g);
    if (a === null || a === 0) return;
    const lv = level(a);
    const t = window.setTimeout(() => {
      if (g.phase === 'bid') doBid(g, aiBid(g, lv));
      else if (g.phase === 'trump') {
        const d = aiChooseModeAndDiscards(g, lv);
        bubble(a, 'Ich lege 6 Karten ab', 1500);
        doMode(g, d.mode, d.discards);
      } else if (g.phase === 'decline') doDecide(g, aiKingPlays(g, lv));
      else if (g.phase === 'play') doPlay(g, aiBieterCard(g, lv));
    }, g.phase === 'play' ? 550 : 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  const hs = g.hs;
  const legal = useMemo(() => {
    if (g.phase === 'discard' && g.king === 0) return g.hands[0];
    return hs && hs.turn === 0 && g.phase === 'play' && !pause ? legalCards(hs.hands[0], hs.trick, effMode(hs)) : [];
  }, [hs, g.phase, g.king, g.hands, pause]);
  const trickPlays: Play[] = showLast && g.lastTrick ? g.lastTrick.plays : pause ? pause.plays : hs && g.phase === 'play' ? hs.trick : [];
  const myHand = hs && g.phase === 'play' ? hs.hands[0] : g.hands[0] ?? [];
  const handSizes = [0, 1, 2].map((p) => (hs && g.phase === 'play' ? hs.hands[p].length : g.hands[p]?.length ?? 0));
  const last = g.results[g.results.length - 1];
  const kingName = g.king === null ? null : NAMES[g.king];
  const roundPts = hs && g.phase === 'play' ? sideTrickPoints(g).pts : null;

  const toggle = (c: Card) => setSel((s) => (s.some((x) => sameCard(x, c)) ? s.filter((x) => !sameCard(x, c)) : s.length < 6 ? [...s, c] : s));

  const center = g.phase === 'bid' ? (
    <>
      <div className="talon">
        {g.talon.map((c, i) => (i < 3 ? <CardView key={i} faceDown style={style} width={40} /> : <CardView key={i} card={c} style={style} width={40} />))}
      </div>
      <div className="bid-log">{g.highBid === null ? 'Noch kein Gebot' : `Höchstes Gebot: ${g.highBid} (${NAMES[g.highBidder!]})`}</div>
    </>
  ) : g.phase === 'decline' && g.bottomCard ? (
    <>
      <CardView card={g.bottomCard} style={style} width={48} />
      <div className="bid-log">Bodentrumpf (bei {NAMES[g.dealer]})</div>
    </>
  ) : null;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          {g.king === null ? (
            <span className="team us">Runde 1 · Reizen</span>
          ) : (
            <>
              <span className={`team ${g.king === 0 ? 'us' : ''}`}>König {kingName} <b>{g.scores[0]}</b><span className="goal">/{g.bid}</span></span>
              <span className={`team ${g.king !== 0 ? 'us' : ''}`}>Gegner <b>{g.scores[1]}</b><span className="goal">/{config.oppTarget}</span></span>
            </>
          )}
        </div>
        {g.mode ? <ModeBadge mode={g.mode} style={style} /> : <span className="mode-badge">Trumpf?</span>}
      </div>

      <TableBody
        style={style}
        positions={POSITIONS}
        handSizes={handSizes}
        myHand={myHand}
        legal={legal}
        selected={g.phase === 'discard' ? sel : undefined}
        onPlay={(c) => (g.phase === 'discard' ? toggle(c) : doPlay(g, c))}
        trickPlays={trickPlays}
        activeSeat={pause ? null : actor(g)}
        bubbles={bubbles}
        lastTrickButton={!!g.lastTrick && !pause && g.phase === 'play'}
        onShowLast={setShowLast}
        center={center}
        seatLabel={(p) => (
          <>
            {NAMES[p]} <small>{LEVEL_NAMES[level(p)]}</small>
            {g.king === p && <span className="chip">König</span>}
            {g.dealer === p && <span className="chip light">Geber</span>}
          </>
        )}
        handPoints={roundPts && <span>Diese Runde: König {roundPts[0]} · Gegner {roundPts[1]}{g.discards.length > 0 && g.king !== 0 ? ' (ohne Abgelegtes)' : ''}</span>}
        myInfo={
          <>
            {g.king === 0 && <span className="chip">König</span>}
            {g.dealer === 0 && <span className="chip light">Geber</span>}
            {g.king === 0 && g.discards.length > 0 && g.phase === 'play' && <span className="chip light">Abgelegt: {g.discards.reduce((s, c) => s + (g.mode ? cardPoints(c, g.mode) : 0), 0)} Pkt.</span>}
          </>
        }
      />

      {g.phase === 'bid' && g.bidTurn === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>{g.highBid === null ? 'Dein Gebot' : `Höchstes Gebot: ${g.highBid} (${NAMES[g.highBidder!]})`}</h3>
            <p className="muted">Wie viele Punkte machst du als König über die ganze Partie, bevor die Gegner {config.oppTarget} erreichen?</p>
            <div className="talon">
              {g.talon.map((c, i) => (i < 3 ? <CardView key={i} faceDown style={style} width={38} /> : <CardView key={i} card={c} style={style} width={38} />))}
            </div>
            <div className="predict-row">
              <button className="secondary sm" onClick={() => setBidValue((x) => Math.max(minNextBid(g), x - config.bidStep))}>−{config.bidStep}</button>
              <input className="num big" type="number" min={minNextBid(g)} step={config.bidStep} value={Math.max(bidValue, minNextBid(g))} onChange={(e) => setBidValue(Number(e.target.value) || minNextBid(g))} aria-label="Gebot" />
              <button className="secondary sm" onClick={() => setBidValue((x) => Math.max(minNextBid(g), x) + config.bidStep)}>+{config.bidStep}</button>
            </div>
            <button className="primary" onClick={() => doBid(g, Math.max(bidValue, minNextBid(g)))}>Bieten {Math.max(bidValue, minNextBid(g))}</button>
            <button className="secondary" onClick={() => doBid(g, null)}>Fort (passen)</button>
          </div>
        </div>
      )}

      {g.phase === 'trump' && g.king === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>Du bist König mit {g.bid}! Wähle Trumpf</h3>
            <p className="muted">Du hast die 6 Karten vom Tisch aufgenommen. Danach legst du 6 Karten ab.</p>
            <div className="mode-grid">
              {MODES_R1.map((m) => <button key={JSON.stringify(m)} onClick={() => doMode(g, m)}><ModeBadge mode={m} style={style} /></button>)}
            </div>
          </div>
        </div>
      )}

      {g.phase === 'discard' && g.king === 0 && (
        <div className="modal low passthrough">
          <div className="panel">
            <h3>Lege 6 Karten ab ({sel.length}/6)</h3>
            <p className="muted">Tippe Karten an. Die Punkte der abgelegten Karten zählen für dich.</p>
            <button className="primary" disabled={sel.length !== 6} onClick={() => { const s = sel; setSel([]); setG(discard(g, s)); }}>Ablegen und ausspielen</button>
          </div>
        </div>
      )}

      {g.phase === 'decline' && g.king === 0 && (
        <div className="modal low">
          <div className="panel">
            <h3>Spielst du mit?</h3>
            <div className="trump-show">
              Trumpf: <ModeBadge mode={g.mode!} style={style} />
              {g.bottomCard && <CardView card={g.bottomCard} style={style} width={44} />}
            </div>
            <p className="muted">Steigst du aus, schreiben die Gegner {config.declinePoints} (plus Stöck) und du nichts.</p>
            <button className="primary" onClick={() => doDecide(g, true)}>Mitspielen</button>
            <button className="secondary" onClick={() => doDecide(g, false)}>Aussteigen</button>
          </div>
        </div>
      )}

      {g.phase === 'handEnd' && !pause && last && (
        <div className="modal">
          <div className="panel">
            <h3>Runde {g.results.length}: <ModeBadge mode={last.mode} style={style} /></h3>
            {last.declined && <p className="muted">{kingName === 'Du' ? 'Du bist' : `${kingName} ist`} ausgestiegen.</p>}
            <ResultTable g={g} />
            {last.match !== null && <p className="match">{last.match === 0 ? `Match für den König!` : 'Match für die Gegner!'}</p>}
            <button className="primary" onClick={() => setG(nextBieterHand(g))}>Nächste Runde</button>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && !pause && (
        <div className="modal">
          <div className="panel">
            <h3>{(g.winner === 0) === (g.king === 0) ? 'Gewonnen! 🏆' : 'Verloren'}</h3>
            <p>{g.winner === 0 ? `Der König (${kingName}) hat sein Gebot von ${g.bid} erreicht.` : `Die Gegner haben ${config.oppTarget} erreicht, bevor der König (${kingName}) auf ${g.bid} kam.`}</p>
            {last && <ResultTable g={g} />}
            <button className="primary" onClick={() => { setG(newBieter(config)); setBubbles({}); setBidValue(config.minBid); }}>Neue Partie</button>
            <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel</h3>
            {g.king !== null && <p className="muted">König {kingName} mit Gebot {g.bid}</p>}
            <table className="result">
              <thead><tr><th>#</th><th>Spiel</th><th>König</th><th>Gegner</th></tr></thead>
              <tbody>
                {g.results.map((r, i) => (
                  <tr key={i}><td>{i + 1}</td><td><ModeBadge mode={r.mode} style={style} />{r.declined ? ' (ausgestiegen)' : ''}</td><td>{r.total[0]}</td><td>{r.total[1]}</td></tr>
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

function ResultTable({ g }: { g: BieterGame }) {
  const r = g.results[g.results.length - 1];
  return (
    <table className="result">
      <thead><tr><th></th><th>König</th><th>Gegner</th></tr></thead>
      <tbody>
        <tr><td>Stöck</td><td>{r.stoeck[0]}</td><td>{r.stoeck[1]}</td></tr>
        <tr><td>Weis</td><td>{r.weis[0]}</td><td>{r.weis[1]}</td></tr>
        <tr><td>{r.declined ? 'Ausgestiegen' : r.handNo === 0 ? 'Stiche + Abgelegtes' : 'Stiche'}</td><td>{r.tricks[0]}</td><td>{r.tricks[1]}</td></tr>
        <tr className="sum"><td>Total</td><td>{g.scores[0]} / {g.bid}</td><td>{g.scores[1]} / {g.config.oppTarget}</td></tr>
      </tbody>
    </table>
  );
}

