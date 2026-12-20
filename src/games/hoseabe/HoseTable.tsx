import { named } from '../../ui/playerNames';
import { useGameState, useIsResumed } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle } from '../../core/cards';
import { sameCard } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { POS, TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import type { HoseConfig, HoseGame } from './state';
import { canKnock, handValue, hoseActor, hoseDealer, hoseKnock, hoseSwap, hoseSwapAll, newHose, nextHoseRound } from './state';
import { aiHoseAction, applyHose } from './ai';

export function hoseNames(p: number): string[] {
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
const fmt = (v: number) => (v === 30.5 ? '30½' : String(v));

function simulateRest(g0: HoseGame, level: (s: number) => AiLevel): HoseGame {
  let g = g0;
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 5000) {
    if (g.phase === 'roundEnd') { g = nextHoseRound(g); continue; }
    g = applyHose(g, aiHoseAction(g, Math.min(2, level(hoseActor(g))) as AiLevel));
  }
  return g;
}

export function HoseTable({ config, style, onExit }: { config: HoseConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<HoseGame>(config, style, () => newHose(config));
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [handSel, setHandSel] = useState<Card | null>(null);
  const [midSel, setMidSel] = useState<Card | null>(null);
  const [watching, setWatching] = useState(false);
  const timers = useRef<number[]>([]);
  const seenEv = useRef(useIsResumed() ? g.evId : 0);
  const n = config.players;
  const NAMES = hoseNames(n);
  const level = (seat: number) => (config.aiLevel[seat - 1] ?? 2) as AiLevel;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    for (const e of g.events) {
      if (e.id <= seenEv.current) continue;
      setBubbles((b) => ({ ...b, [e.seat]: e.text }));
      timers.current.push(window.setTimeout(() => setBubbles((b) => { const x = { ...b }; if (x[e.seat] === e.text) delete x[e.seat]; return x; }), 1600));
    }
    seenEv.current = g.evId;
  }, [g]);

  const meOut = g.out.includes(0) && g.phase !== 'gameOver';
  const running = g.phase === 'play' || g.phase === 'dealer';
  const actor = running ? hoseActor(g) : -1;

  useEffect(() => {
    if (actor < 0 || actor === 0) return;
    if (meOut && !watching) return;
    const t = window.setTimeout(() => setG((cur) => (cur === g ? applyHose(g, aiHoseAction(g, level(actor))) : cur)), meOut ? 500 : 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, watching]);

  useEffect(() => {
    if (meOut && watching && g.phase === 'roundEnd') {
      const t = window.setTimeout(() => setG(nextHoseRound(g)), 2500);
      return () => clearTimeout(t);
    }
  }, [g, meOut, watching]);

  const myTurn = actor === 0;
  const hand = g.hands[0];
  const legal = useMemo(() => (myTurn && g.phase === 'play' ? hand : []), [myTurn, g.phase, hand]);

  const doSwap = () => { if (handSel && midSel) { setG(hoseSwap(g, handSel, midSel)); setHandSel(null); setMidSel(null); } };
  const act = (ng: HoseGame) => { setG(ng); setHandSel(null); setMidSel(null); };

  const center = (
    <div className="ar-center">
      {g.middle.length > 0 ? (
        <div className="hose-mid">
          {g.middle.map((c) => (
            <CardView key={`${c.suit}${c.rank}`} card={c} style={style} width={62} playable={myTurn && g.phase === 'play'}
              className={midSel && sameCard(midSel, c) ? 'selected' : ''} onClick={() => myTurn && g.phase === 'play' && setMidSel(midSel && sameCard(midSel, c) ? null : c)} />
          ))}
        </div>
      ) : <div className="hose-mid"><CardView faceDown style={style} width={54} /></div>}
      {g.knocker !== null && <span className="chip weis">{NAMES[g.knocker]} {g.knocker === 0 ? 'hast' : 'hat'} geklopft</span>}
    </div>
  );

  const lifeChip = (s: number) => (g.out.includes(s) ? <span className="chip">raus</span> : g.lives[s] === 0 ? <span className="chip weis">schwimmt</span> : <span className="chip light">{'●'.repeat(g.lives[s])}</span>);
  const last = g.results[g.results.length - 1];
  const myVal = hand.length ? handValue(hand) : 0;

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score">
          <span className="team us">Du {g.out.includes(0) ? 'raus' : g.lives[0] === 0 ? 'schwimmst' : '●'.repeat(g.lives[0])}</span>
          <span className="sep">Runde {g.results.length + (running ? 1 : 0)}</span>
        </div>
        <span className="mode-badge">Hose abe</span>
      </div>

      <TableBody
        layout="center"
        style={style}
        positions={positionsFor(n)}
        handSizes={g.hands.map((h) => h.length)}
        myHand={hand}
        legal={legal}
        onPlay={(c) => setHandSel(handSel && sameCard(handSel, c) ? null : c)}
        trickPlays={[]}
        activeSeat={actor >= 0 ? actor : null}
        bubbles={bubbles}
        lastTrickButton={false}
        onShowLast={() => {}}
        center={center}
        selected={handSel ? [handSel] : []}
        seatLabel={(s) => (
          <>
            {SHORT[NAMES[s]] ?? NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            {lifeChip(s)}
            {g.dealer === s && <span className="chip light">Geber</span>}
          </>
        )}
        handPoints={myTurn ? (g.phase === 'dealer' ? <>Du gibst: Karten behalten oder offen hinlegen und 3 neue nehmen</> : g.knocker !== null ? <>Letzter Zug: tauschen</> : <>Eine Karte aus der Hand und eine aus der Mitte wählen – oder klopfen</>) : null}
        myInfo={
          <div className="ts-actions">
            {hand.length > 0 && <span className="chip light">Wert {fmt(myVal)}</span>}
            {myTurn && g.phase === 'dealer' && (
              <>
                <button className="primary small" onClick={() => act(hoseDealer(g, true))}>Behalten</button>
                <button className="secondary small" onClick={() => act(hoseDealer(g, false))}>Offen hinlegen</button>
              </>
            )}
            {myTurn && g.phase === 'play' && (
              <>
                <button className="primary small" disabled={!handSel || !midSel} onClick={doSwap}>Tauschen</button>
                <button className="secondary small" onClick={() => act(hoseSwapAll(g))}>Alle 3</button>
                {canKnock(g) && <button className="secondary small" onClick={() => act(hoseKnock(g))}>Klopfen</button>}
              </>
            )}
          </div>
        }
      />

      {meOut && !watching && g.phase !== 'gameOver' && (
        <div className="modal">
          <div className="panel">
            <h3>Du bist ausgeschieden</h3>
            <button className="primary" onClick={() => setG(simulateRest(g, level))}>Auswerten</button>
            <button className="secondary" onClick={() => setWatching(true)}>Zuschauen</button>
          </div>
        </div>
      )}

      {(g.phase === 'roundEnd' || g.phase === 'gameOver') && last && !(meOut && (watching || g.phase === 'roundEnd' && !watching)) && (
        <div className="modal">
          <div className="panel">
            {g.phase === 'gameOver' && <h3>{g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>}
            <h3>{last.reason === 'hose' ? `Hose abe von ${NAMES[last.special!]}!` : last.reason === 'fire' ? `Füür im Dach von ${NAMES[last.special!]}!` : last.reason === 'auto' ? 'Aufdecken (niemand hat geklopft)' : `${NAMES[last.knocker!]} ${last.knocker === 0 ? 'hast' : 'hat'} geklopft`}</h3>
            <table className="result small">
              <thead><tr><th></th><th>Karten</th><th>Wert</th><th></th></tr></thead>
              <tbody>
                {NAMES.map((nm, s) => last.hands[s].length > 0 && (
                  <tr key={nm}><td>{SHORT[nm] ?? nm}</td><td className="ts-rest">{last.hands[s].map((c, i) => <CardView key={i} card={c} style={style} width={24} />)}</td><td>{fmt(last.values[s])}</td>
                    <td>{last.eliminated.includes(s) ? 'raus' : last.pay[s] ? `−${last.pay[s]}` : ''}</td></tr>
                ))}
              </tbody>
            </table>
            {g.phase === 'gameOver' ? (
              <>
                <p className="muted">Reihenfolge: {g.finished.map((s) => NAMES[s]).join(', ')}</p>
                <button className="primary" onClick={() => { setG(newHose(config)); setBubbles({}); seenEv.current = 0; setWatching(false); }}>Neue Partie</button>
                <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
              </>
            ) : <button className="primary" onClick={() => setG(nextHoseRound(g))}>Nächste Runde</button>}
          </div>
        </div>
      )}
    </div>
  );
}
