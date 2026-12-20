import { named } from '../../ui/playerNames';
import { useGameState, useIsResumed } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { sameCard } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import type { Play } from '../schieber/rules';
import { LEVEL_NAMES } from '../schieber/labels';
import { ModeBadge } from '../schieber/SchieberTable';
import { POS, TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import type { Bid, ChConfig, ChGame, ChPlay } from './state';
import { activeSeats, chActor, chLegal, exchanger, legalBids, newCh, nextChRound, sixHolder } from './state';
import type { ChAction } from './ai';
import { aiChAction, applyCh } from './ai';

export function chNames(p: number): string[] {
  switch (p) {
    case 2: return named(['Du', 'Gegenüber']);
    case 3: return named(['Du', 'Rechts', 'Links']);
    case 5: return named(['Du', 'Rechts', 'Oben rechts', 'Oben links', 'Links']);
    case 6: return named(['Du', 'Rechts', 'Oben rechts', 'Gegenüber', 'Oben links', 'Links']);
    case 7: return named(['Du', 'Rechts', 'Oben rechts', 'Oben Mitte rechts', 'Oben Mitte links', 'Oben links', 'Links']);
    default: return named(['Du', 'Rechts', 'Gegenüber', 'Links']);
  }
}
function positionsFor(p: number): string[] {
  switch (p) {
    case 2: return ['bottom', 'top'];
    case 3: return ['bottom', 'right', 'left'];
    case 5: return ['bottom', 'right', 'topright', 'topleft', 'left'];
    case 6: return ['bottom', 'right', 'topright', 'top', 'topleft', 'left'];
    case 7: return ['bottom', 'right', 'topright', 'tmr', 'tml', 'topleft', 'left'];
    default: return POS;
  }
}
const SHORT: Record<string, string> = { 'Oben Mitte rechts': 'Mitte re.', 'Oben Mitte links': 'Mitte li.' };
const BID_TXT: Record<Bid, string> = { chratze: 'Chratze', mitgo: 'Mitgo', weg: 'Weg' };

export function ChratzeTable({ config, style, onExit }: { config: ChConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<ChGame>(config, style, () => newCh(config));
  const [pause, setPause] = useState<ChPlay[] | null>(null);
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [sel, setSel] = useState<Card[]>([]);
  const [showBoard, setShowBoard] = useState(false);
  const timers = useRef<number[]>([]);
  const seenEv = useRef(useIsResumed() ? g.evId : 0);
  const n = config.players;
  const NAMES = chNames(n);
  const level = (seat: number) => (config.aiLevel[seat - 1] ?? 2) as AiLevel;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    for (const e of g.events) {
      if (e.id <= seenEv.current) continue;
      setBubbles((b) => ({ ...b, [e.seat]: e.text }));
      timers.current.push(window.setTimeout(() => setBubbles((b) => { const x = { ...b }; if (x[e.seat] === e.text) delete x[e.seat]; return x; }), 1700));
    }
    seenEv.current = g.evId;
  }, [g]);

  const act = (game: ChGame, a: ChAction) => {
    const ng = applyCh(game, a);
    if (a.kind === 'play' && game.trick.length > 0 && ng.trick.length === 0) {
      setPause([...game.trick, { seat: game.turn, card: a.card }]);
      timers.current.push(window.setTimeout(() => setPause(null), 1300));
    }
    setG(ng);
    setSel([]);
  };

  const running = g.phase === 'bid' || g.phase === 'exchange' || g.phase === 'discard' || g.phase === 'play';
  const actor = running ? chActor(g) : -1;
  useEffect(() => {
    if (pause || actor < 0 || actor === 0) return;
    const t = window.setTimeout(() => act(g, aiChAction(g, level(actor))), g.phase === 'play' ? 650 : 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, pause]);

  const myTurn = actor === 0 && !pause;
  const hand = g.hands[0];
  const legal = useMemo(() => {
    if (!myTurn) return [];
    if (g.phase === 'play') return chLegal(g);
    if (g.phase === 'exchange' || g.phase === 'discard') return hand;
    return [];
  }, [g, myTurn, hand]);

  const tap = (c: Card) => {
    if (g.phase === 'play') return act(g, { kind: 'play', card: c });
    if (g.phase === 'discard') return act(g, { kind: 'discard', card: c });
    if (g.phase === 'exchange') setSel(sel.some((x) => sameCard(x, c)) ? sel.filter((x) => !sameCard(x, c)) : [...sel, c]);
  };

  const trickPlays: Play[] = (pause ?? (g.phase === 'play' ? g.trick : [])).map((p) => ({ player: p.seat, card: p.card }));
  const active = activeSeats(g);
  const center = (
    <div className="ar-center">
      <div className="talon" style={{ gap: 10, alignItems: 'center' }}>
        <div className="ts-stock"><CardView faceDown style={style} width={50} /><span>{g.stock.length}</span></div>
        <CardView card={g.upcard} style={style} width={58} />
      </div>
      <span className="chip light">Topf {g.pot}</span>
    </div>
  );
  const last = g.results[g.results.length - 1];
  const canSix = myTurn && g.phase === 'exchange' && exchanger(g) === 0 && sixHolder(g) === 0 && g.sixSwapped === null && g.upcard.rank !== 6;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Du <b>{g.marks[0]}</b></span>
          <span className="sep">Runde {Math.min(g.roundNo + (running ? 1 : 0), config.rounds)}/{config.rounds} · Topf {g.pot}</span>
        </div>
        <ModeBadge mode={{ kind: 'trump', suit: g.trump }} style={style} />
      </div>

      <TableBody
        style={style}
        positions={positionsFor(n)}
        handSizes={g.hands.map((h, s) => (g.phase === 'play' && !active.includes(s) ? 0 : h.length))}
        myHand={g.phase === 'play' && !active.includes(0) ? [] : hand}
        legal={legal}
        onPlay={tap}
        trickPlays={trickPlays}
        activeSeat={actor >= 0 && !pause ? actor : null}
        bubbles={bubbles}
        lastTrickButton={false}
        onShowLast={() => {}}
        center={center}
        selected={sel}
        seatLabel={(s) => (
          <>
            {SHORT[NAMES[s]] ?? NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            {g.bids[s] && <span className={`chip ${g.bids[s] === 'chratze' ? 'weis' : 'light'}`}>{BID_TXT[g.bids[s]!]}</span>}
            {g.phase === 'play' && active.includes(s) && <span className="chip light">{g.tricks[s]} St.</span>}
            <span className="chip light">{g.marks[s]}</span>
            {g.dealer === s && <span className="chip light">Geber</span>}
          </>
        )}
        handPoints={myTurn ? (g.phase === 'bid' ? <>Ansagen: Chratze (2 Stiche), Mitgo (1 Stich) oder Weg</> : g.phase === 'exchange' ? <>Karten zum Tauschen antippen (oder keine)</> : g.phase === 'discard' ? <>5 Karten: eine ablegen</> : <>Du bist dran</>) : g.phase === 'play' && !active.includes(0) ? <>Du bist weg – die anderen spielen</> : null}
        myInfo={
          <div className="ts-actions">
            {g.phase === 'play' && active.includes(0) && <span className="chip light">{g.tricks[0]} Stich{g.tricks[0] === 1 ? '' : 'e'} / {g.chratzer === 0 ? 2 : 1}</span>}
            {myTurn && g.phase === 'bid' && legalBids(g).map((b) => (
              <button key={b} className={b === 'weg' ? 'secondary small' : 'primary small'} onClick={() => act(g, { kind: 'bid', bid: b })}>{BID_TXT[b]}</button>
            ))}
            {myTurn && g.phase === 'exchange' && (
              <>
                {canSix && <button className="secondary small" onClick={() => act(g, { kind: 'six' })}>Trumpf-6 tauschen</button>}
                <button className="primary small" onClick={() => act(g, { kind: 'exchange', cards: sel })}>{sel.length ? `${sel.length} tauschen` : 'Behalten'}</button>
              </>
            )}
          </div>
        }
      />

      {(g.phase === 'roundEnd' || g.phase === 'gameOver') && !pause && last && (
        <div className="modal">
          <div className="panel">
            {g.phase === 'gameOver' && <h3>{g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>}
            <h3>{NAMES[last.chratzer]} {last.success[last.chratzer] ? (last.chratzer === 0 ? 'schaffst' : 'schafft') : (last.chratzer === 0 ? 'verfehlst' : 'verfehlt')} die Chratze</h3>
            <table className="result small">
              <thead><tr><th></th><th>Ansage</th><th>Stiche</th><th>+/−</th><th>Total</th></tr></thead>
              <tbody>
                {NAMES.map((nm, s) => (
                  <tr key={nm}><td>{SHORT[nm] ?? nm}</td><td>{last.bids[s] ? BID_TXT[last.bids[s]!] : ''}</td><td>{last.bids[s] === 'weg' ? '' : last.tricks[s]}</td><td>{last.delta[s] > 0 ? `+${last.delta[s]}` : last.delta[s] || ''}</td><td>{g.marks[s]}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="muted">Im Topf bleiben {last.potAfter}.</p>
            {g.phase === 'roundEnd' ? (
              <button className="primary" onClick={() => setG(nextChRound(g))}>Nächste Runde</button>
            ) : (
              <>
                <button className="primary" onClick={() => { setG(newCh(config)); setBubbles({}); seenEv.current = 0; }}>Neue Partie</button>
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
            <table className="result small">
              <thead><tr><th>#</th>{NAMES.map((nm) => <th key={nm}>{SHORT[nm] ?? nm}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => <tr key={i}><td>{i + 1}</td>{r.delta.map((v, j) => <td key={j}>{j === r.chratzer ? '★' : ''}{v || ''}</td>)}</tr>)}
                <tr className="sum"><td>Total</td>{g.marks.map((v, j) => <td key={j}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
