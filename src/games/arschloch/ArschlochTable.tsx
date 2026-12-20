import { named } from '../../ui/playerNames';
import { useGameState, useIsResumed } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { sameCard } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { POS, TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import type { ArConfig, ArGame } from './state';
import { arActor, arGive, arOptions, arPass, arPlay, canPass, isLegalPlay, lastPlay, newAr, nextArRound, roleName, valueOf } from './state';
import { aiArAction, applyAr } from './ai';

export function arNames(p: number): string[] {
  switch (p) {
    case 5: return named(['Du', 'Rechts', 'Oben rechts', 'Oben links', 'Links']);
    case 6: return named(['Du', 'Rechts', 'Oben rechts', 'Gegenüber', 'Oben links', 'Links']);
    case 7: return named(['Du', 'Rechts', 'Oben rechts', 'Oben Mitte rechts', 'Oben Mitte links', 'Oben links', 'Links']);
    default: return named(['Du', 'Rechts', 'Gegenüber', 'Links']);
  }
}
function positionsFor(p: number): string[] {
  switch (p) {
    case 5: return ['bottom', 'right', 'topright', 'topleft', 'left'];
    case 6: return ['bottom', 'right', 'topright', 'top', 'topleft', 'left'];
    case 7: return ['bottom', 'right', 'topright', 'tmr', 'tml', 'topleft', 'left'];
    default: return POS;
  }
}
const SHORT: Record<string, string> = { 'Oben Mitte rechts': 'Mitte re.', 'Oben Mitte links': 'Mitte li.' };

export function ArschlochTable({ config, style, onExit }: { config: ArConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<ArGame>(config, style, () => newAr(config));
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [sel, setSel] = useState<Card[]>([]);
  const [showBoard, setShowBoard] = useState(false);
  const timers = useRef<number[]>([]);
  const seenEv = useRef(useIsResumed() ? g.evId : 0);
  const n = config.players;
  const NAMES = arNames(n);
  const level = (seat: number) => (config.aiLevel[seat - 1] ?? 2) as AiLevel;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    for (const e of g.events) {
      if (e.id <= seenEv.current) continue;
      setBubbles((b) => ({ ...b, [e.seat]: e.text }));
      timers.current.push(window.setTimeout(() => setBubbles((b) => { const x = { ...b }; if (x[e.seat] === e.text) delete x[e.seat]; return x; }), 1500));
    }
    seenEv.current = g.evId;
  }, [g]);

  const actor = g.phase === 'play' || g.phase === 'exchange' ? arActor(g) : -1;
  const meOut = g.phase === 'play' && g.out.includes(0);
  useEffect(() => {
    if (actor < 0 || actor === 0) return;
    const pileEnded = g.phase === 'play' && g.pile.length === 0;
    const t = window.setTimeout(() => setG((cur) => (cur === g ? applyAr(g, aiArAction(g, level(actor))) : cur)), meOut ? 250 : pileEnded ? 900 : 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);

  // keep the last trick visible briefly after it is cleared
  const [shownPile, setShownPile] = useState(g.pile);
  useEffect(() => {
    if (g.pile.length) { setShownPile(g.pile); return; }
    const t = window.setTimeout(() => setShownPile([]), 800);
    return () => clearTimeout(t);
  }, [g.pile]);

  const myTurn = actor === 0;
  const opts = useMemo(() => (myTurn && g.phase === 'play' ? arOptions(g) : []), [g, myTurn]);
  const hand = g.hands[0];
  const legalCards = g.phase === 'exchange' && myTurn ? hand : hand.filter((c) => opts.some((o) => valueOf(config, o[0]) === valueOf(config, c)));
  const needed = g.phase === 'exchange' && myTurn ? g.exchanges[0].n : null;

  const tap = (c: Card) => {
    if (sel.some((x) => sameCard(x, c))) { setSel(sel.filter((x) => !sameCard(x, c))); return; }
    if (needed !== null) { setSel(sel.length >= needed ? [...sel.slice(1), c] : [...sel, c]); return; }
    const same = sel.filter((x) => valueOf(config, x) === valueOf(config, c));
    const top = lastPlay(g);
    const next = [...same, c];
    if (top && next.length > top.cards.length) next.shift();
    setSel(next);
  };
  const doPlay = () => { setG(arPlay(g, sel)); setSel([]); };
  const doPass = () => { setG(arPass(g)); setSel([]); };
  const doGive = () => { setG(arGive(g, sel)); setSel([]); };

  const top = shownPile.length ? shownPile[shownPile.length - 1] : null;
  const exchangeInfo = g.played.length === 0 && g.gifts.length > 0 ? g.gifts.filter((x) => x.from === 0 || x.to === 0) : [];
  const center = (
    <div className="ar-center">
      {top ? (
        <>
          <div className="ar-pile">{top.cards.map((c, i) => <CardView key={i} card={c} style={style} width={58} />)}</div>
          <span className="chip light">{NAMES[top.seat]}</span>
        </>
      ) : g.phase === 'play' ? <span className="muted">{NAMES[g.turn]} {g.turn === 0 ? 'spielst' : 'spielt'} aus</span> : null}
      {exchangeInfo.map((x, i) => (
        <div key={i} className="ar-gift">
          {x.from === 0 ? `Du gibst ${NAMES[x.to]}:` : `${NAMES[x.from]} gibt dir:`}
          {x.cards.map((c, j) => <CardView key={j} card={c} style={style} width={30} />)}
        </div>
      ))}
    </div>
  );

  const prev = g.prevOrder;
  const roleOf = (s: number) => (prev ? roleName(n, prev.indexOf(s)) : null);
  const last = g.results[g.results.length - 1];

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => setShowBoard(true)}>
          <span className="team us">Du <b>{g.scores[0]}</b></span>
          <span className="sep">Runde {Math.min(g.results.length + (g.phase === 'play' || g.phase === 'exchange' ? 1 : 0), config.rounds)}/{config.rounds}</span>
        </div>
        <span className="mode-badge">{roleOf(0) ?? 'Arschlöchle'}</span>
      </div>

      <TableBody
        layout="center"
        style={style}
        positions={positionsFor(n)}
        handSizes={g.hands.map((h) => Math.min(h.length, 9))}
        myHand={hand}
        legal={myTurn ? legalCards : []}
        onPlay={tap}
        trickPlays={[]}
        activeSeat={actor >= 0 ? actor : null}
        bubbles={bubbles}
        lastTrickButton={false}
        onShowLast={() => {}}
        center={center}
        selected={sel}
        seatLabel={(s) => (
          <>
            {SHORT[NAMES[s]] ?? NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            <span className="chip light">{g.hands[s].length} K.</span>
            {g.out.includes(s) && g.phase === 'play' ? <span className="chip">{roleName(n, g.out.indexOf(s))}</span> : roleOf(s) && <span className="chip light">{roleOf(s)}</span>}
          </>
        )}
        handPoints={myTurn ? (needed !== null ? <>Wähle {needed} Karte{needed > 1 ? 'n' : ''} zum Zurückgeben</> : lastPlay(g) ? <>{lastPlay(g)!.cards.length} höhere Karte{lastPlay(g)!.cards.length > 1 ? 'n' : ''} legen oder passen</> : <>Du spielst aus: eine oder mehrere gleiche Karten</>) : meOut ? <>Du bist {roleName(n, g.out.indexOf(0))} – die anderen spielen fertig</> : null}
        myInfo={
          <div className="ts-actions">
            {myTurn && g.phase === 'play' && <button className="primary small" disabled={!sel.length || !isLegalPlay(g, sel)} onClick={doPlay}>Legen{sel.length ? ` (${sel.length})` : ''}</button>}
            {myTurn && g.phase === 'play' && canPass(g) && <button className="secondary small" onClick={doPass}>Passen</button>}
            {myTurn && needed !== null && <button className="primary small" disabled={sel.length !== needed} onClick={doGive}>Geben</button>}
            <span className="chip light">{g.scores[0]} P.</span>
          </div>
        }
      />

      {(g.phase === 'handEnd' || g.phase === 'gameOver') && last && (
        <div className="modal">
          <div className="panel">
            {g.phase === 'gameOver' && <h3>{g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>}
            <h3>Runde {g.results.length}</h3>
            <table className="result small">
              <thead><tr><th>Rang</th><th>Spieler</th><th>Rolle</th><th>+</th><th>Total</th></tr></thead>
              <tbody>{last.map((s, i) => <tr key={s}><td>{i + 1}</td><td>{NAMES[s]}</td><td>{roleName(n, i)}</td><td>{n - 1 - i}</td><td>{g.scores[s]}</td></tr>)}</tbody>
            </table>
            {g.phase === 'handEnd' ? (
              <button className="primary" onClick={() => setG(nextArRound(g))}>Nächste Runde</button>
            ) : (
              <>
                <button className="primary" onClick={() => { setG(newAr(config)); setBubbles({}); seenEv.current = 0; }}>Neue Partie</button>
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
                {g.results.map((r, i) => <tr key={i}><td>{i + 1}</td>{NAMES.map((_, s) => <td key={s}>{n - 1 - r.indexOf(s)}</td>)}</tr>)}
                <tr className="sum"><td>Total</td>{g.scores.map((v, j) => <td key={j}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
