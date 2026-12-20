import { named } from '../../ui/playerNames';
import { useGameState, useIsResumed } from '../../ui/session';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DeckStyle, Suit } from '../../core/cards';
import { SUIT_NAMES, SUITS } from '../../core/cards';
import type { AiLevel } from '../schieber/state';
import { LEVEL_NAMES } from '../schieber/labels';
import { POS, TableBody } from '../../ui/TableBody';
import { CardView } from '../../ui/CardView';
import { SuitIcon } from '../../ui/SuitIcon';
import type { TSConfig, TSGame } from './state';
import { handPoints, inRound, newTS, nextTSHand, topCard, tsDraw, tsLegal, tsPass, tsPlay, tsSwap, tsWish } from './state';
import { aiTSAction, applyAction } from './ai';

export function tsNames(p: number): string[] {
  switch (p) {
    case 2: return named(['Du', 'Gegenüber']);
    case 3: return named(['Du', 'Rechts', 'Links']);
    case 5: return named(['Du', 'Rechts', 'Oben rechts', 'Oben links', 'Links']);
    default: return named(['Du', 'Rechts', 'Gegenüber', 'Links']);
  }
}
function positionsFor(p: number): string[] {
  switch (p) {
    case 2: return ['bottom', 'top'];
    case 3: return ['bottom', 'right', 'left'];
    case 5: return ['bottom', 'right', 'topright', 'topleft', 'left'];
    default: return POS;
  }
}

function simulateRest(g0: TSGame, level: (s: number) => AiLevel): TSGame {
  let g = g0;
  let guard = 0;
  while ((g.phase === 'play' || g.phase === 'wish' || g.phase === 'swap') && guard++ < 5000) g = applyAction(g, aiTSAction(g, Math.min(2, level(g.turn)) as AiLevel), Math.random);
  return g;
}

export function TschauSeppTable({ config, style, onExit }: { config: TSConfig; style: DeckStyle; onExit: () => void }) {
  const [g, setG] = useGameState<TSGame>(config, style, () => newTS(config));
  const [bubbles, setBubbles] = useState<Record<number, string>>({});
  const [said, setSaid] = useState(false);
  const [swapTarget, setSwapTarget] = useState<number | null>(null);
  const [swapGive, setSwapGive] = useState<Card | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const timers = useRef<number[]>([]);
  const seenEv = useRef(useIsResumed() ? g.evId : 0);
  const P = config.players;
  const NAMES = tsNames(P);
  const level = (seat: number) => (config.aiLevel[seat - 1] ?? 2) as AiLevel;
  const SN = SUIT_NAMES[style];
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // speech bubbles from game events
  useEffect(() => {
    for (const e of g.events) {
      if (e.id <= seenEv.current) continue;
      const text = e.text.startsWith('wish:') ? `Wunsch: ${SN[e.text.slice(5) as Suit]}` : e.text;
      setBubbles((b) => ({ ...b, [e.seat]: text }));
      timers.current.push(window.setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[e.seat] === text) delete n[e.seat]; return n; }), 1800));
    }
    seenEv.current = g.evId;
  }, [g, SN]);

  const meOut = g.out.includes(0) && g.phase !== 'handEnd' && g.phase !== 'gameOver';
  const running = g.phase === 'play' || g.phase === 'wish' || g.phase === 'swap';

  useEffect(() => {
    if (!running || g.turn === 0) return;
    const t = window.setTimeout(() => setG((cur) => (cur === g ? applyAction(g, aiTSAction(g, level(g.turn)), Math.random) : cur)), meOut ? 350 : g.drawn ? 450 : 750);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);

  const myTurn = running && g.turn === 0 && !g.out.includes(0);
  const legal = useMemo(() => (myTurn && g.phase === 'play' ? tsLegal(g) : myTurn && g.phase === 'swap' ? g.hands[0] : []), [g, myTurn]);
  const myHand = g.hands[0];
  const canDraw = myTurn && g.phase === 'play' && !g.drawn && (g.pendingDraw > 0 || legal.length === 0);
  const callWord = myHand.length === 2 ? 'Tschau' : myHand.length === 1 ? 'Sepp' : null;

  const play = (c: Card) => {
    if (g.phase === 'swap') { setSwapGive(c); return; }
    setG(tsPlay(g, c, said));
    setSaid(false);
  };
  const doSwap = (target: number | null) => {
    setG(tsSwap(g, target, target === null ? null : swapGive));
    setSwapTarget(null); setSwapGive(null);
  };

  const top = topCard(g);
  const req = g.aceSuit ?? g.wish;
  const center = (
    <div className="ts-center">
      <div className="talon">
        <div className="ts-stock"><CardView faceDown style={style} width={54} /><span>{g.stock.length}</span></div>
        {top && <CardView card={top} style={style} width={60} />}
      </div>
      <div className="ts-state">
        <span className="chip light">{g.dir === 1 ? '↺' : '↻'}</span>
        {g.wish && <span className="chip light"><SuitIcon suit={g.wish} style={style} size={14} /> Wunsch</span>}
        {g.aceSuit && <span className="chip light"><SuitIcon suit={g.aceSuit} style={style} size={14} /> bedienen</span>}
        {g.pendingDraw > 0 && <span className="chip weis">+{g.pendingDraw}</span>}
      </div>
    </div>
  );

  const roundsLabel = config.mode === 'points' ? `Runde ${g.results.length + (running ? 1 : 0)} · bis ${config.loseAt}` : 'Kinder-Variante';
  const last = g.results[g.results.length - 1];

  return (
    <div className="table-wrap">
      <div className="topbar">
        <button className="link" onClick={onExit}>✕</button>
        <div className="score" onClick={() => config.mode === 'points' && setShowBoard(true)}>
          <span className="team us">Du <b>{config.mode === 'points' ? g.scores[0] : myHand.length}</b>{config.mode === 'points' ? '' : ' K.'}</span>
          <span className="sep">{roundsLabel}</span>
        </div>
        <span className="mode-badge">Tschau Sepp</span>
      </div>

      <TableBody
        layout="center"
        style={style}
        positions={positionsFor(P)}
        handSizes={g.hands.map((h) => Math.min(h.length, 12))}
        myHand={myHand}
        legal={legal}
        onPlay={play}
        trickPlays={[]}
        activeSeat={running ? g.turn : null}
        bubbles={bubbles}
        lastTrickButton={false}
        onShowLast={() => {}}
        center={center}
        selected={swapGive ? [swapGive] : []}
        seatLabel={(s) => (
          <>
            {NAMES[s]} <small>{LEVEL_NAMES[level(s)]}</small>
            <span className="chip light">{g.hands[s].length} K.</span>
            {config.mode === 'points' && <span className="chip light">{g.scores[s]} P.</span>}
            {g.out.includes(s) && <span className="chip">fertig {g.out.indexOf(s) + 1}.</span>}
          </>
        )}
        handPoints={myTurn && g.phase === 'play' ? (
          g.drawn ? <>Gezogene Karte legen oder behalten</> : g.pendingDraw > 0 ? <>7 legen oder {g.pendingDraw} Karten ziehen</> : req ? <>{SN[req]} legen{g.aceSuit ? '' : style === 'de' ? ' oder Under' : ' oder Bube'}</> : legal.length ? <>Du bist dran</> : <>Keine passende Karte – ziehen</>
        ) : g.phase === 'swap' && myTurn ? <>Karte zum Abgeben wählen</> : null}
        myInfo={
          <div className="ts-actions">
            {myTurn && g.phase === 'play' && callWord && (
              <button className={`call ${said ? 'on' : ''}`} onClick={() => setSaid(!said)}>{said ? `${callWord}! ✓` : `${callWord} sagen`}</button>
            )}
            {canDraw && <button className="primary small" onClick={() => setG(tsDraw(g))}>{g.pendingDraw > 0 ? `${g.pendingDraw} ziehen` : 'Ziehen'}</button>}
            {myTurn && g.phase === 'play' && g.drawn && <button className="secondary small" onClick={() => setG(tsPass(g))}>Behalten</button>}
            {config.mode === 'points' && <span className="chip light">Hand: {handPoints(myHand)} P.</span>}
          </div>
        }
      />

      {myTurn && g.phase === 'wish' && (
        <div className="modal">
          <div className="panel">
            <h3>Farbe wünschen</h3>
            <div className="mode-grid">
              {SUITS.map((s) => (
                <button key={s} onClick={() => setG(tsWish(g, s))}><SuitIcon suit={s} style={style} size={28} /> {SN[s]} <small>({myHand.filter((c) => c.suit === s).length})</small></button>
              ))}
            </div>
          </div>
        </div>
      )}

      {myTurn && g.phase === 'swap' && (
        <div className="modal passthrough">
          <div className="panel">
            <h3>6: Karte tauschen</h3>
            <p className="muted">{swapGive ? 'Mit wem tauschen? Du bekommst blind eine seiner Karten.' : 'Wähle unten die Karte, die du abgibst.'}</p>
            {swapGive && (
              <div className="mode-grid">
                {inRound(g).filter((s) => s !== 0 && g.hands[s].length > 0).map((s) => (
                  <button key={s} className={swapTarget === s ? 'on' : ''} onClick={() => doSwap(s)}>{NAMES[s]} <small>({g.hands[s].length} K.)</small></button>
                ))}
              </div>
            )}
            <button className="secondary" onClick={() => doSwap(null)}>Nicht tauschen</button>
          </div>
        </div>
      )}

      {meOut && (
        <div className="ts-out">
          Du bist fertig ({g.out.indexOf(0) + 1}.) – <button className="link" onClick={() => setG(simulateRest(g, level))}>Auswerten</button>
        </div>
      )}

      {(g.phase === 'handEnd' || g.phase === 'gameOver') && last && (
        <div className="modal">
          <div className="panel">
            {config.mode === 'points' ? (
              <>
                {g.phase === 'gameOver' && <h3>{g.finished[P - 1] === 0 ? `Verloren – du hast ${g.scores[0]} Punkte` : g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>}
                <h3>Runde {g.results.length}: {NAMES[last.winner]} {last.winner === 0 ? 'bist' : 'ist'} fertig</h3>
                <table className="result small">
                  <thead><tr><th></th><th>Restkarten</th><th>Punkte</th><th>Total</th></tr></thead>
                  <tbody>
                    {NAMES.map((n, s) => (
                      <tr key={n}><td>{n}</td><td className="ts-rest">{g.hands[s].map((c, i) => <CardView key={i} card={c} style={style} width={22} />)}</td><td>{last.points[s]}</td><td>{g.scores[s]}</td></tr>
                    ))}
                  </tbody>
                </table>
                {g.phase === 'gameOver' && <p className="muted">{NAMES[g.finished[P - 1]]} hat {config.loseAt} erreicht und verliert.</p>}
              </>
            ) : (
              <>
                <h3>{g.finished[P - 1] === 0 ? 'Verloren – du bist der Letzte' : g.finished[0] === 0 ? 'Gewonnen! 🏆' : `Rang ${g.finished.indexOf(0) + 1}`}</h3>
                <table className="result small">
                  <thead><tr><th>Rang</th><th>Spieler</th></tr></thead>
                  <tbody>{g.finished.map((s, i) => <tr key={s}><td>{i + 1}</td><td>{NAMES[s]}{i === P - 1 ? ' (verliert)' : ''}</td></tr>)}</tbody>
                </table>
              </>
            )}
            {g.phase === 'handEnd' ? (
              <button className="primary" onClick={() => setG(nextTSHand(g))}>Nächste Runde</button>
            ) : (
              <>
                <button className="primary" onClick={() => { setG(newTS(config)); setBubbles({}); seenEv.current = 0; }}>Neue Partie</button>
                <button className="secondary" onClick={onExit}>Zurück zum Menü</button>
              </>
            )}
          </div>
        </div>
      )}

      {showBoard && (
        <div className="modal" onClick={() => setShowBoard(false)}>
          <div className="panel">
            <h3>Tafel (ab {config.loseAt} verloren)</h3>
            <table className="result small">
              <thead><tr><th>#</th>{NAMES.map((n) => <th key={n}>{n}</th>)}</tr></thead>
              <tbody>
                {g.results.map((r, i) => <tr key={i}><td>{i + 1}</td>{r.points.map((v, j) => <td key={j}>{r.winner === j ? '✓' : v}</td>)}</tr>)}
                <tr className="sum"><td>Total</td>{g.scores.map((v, j) => <td key={j}>{v}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
