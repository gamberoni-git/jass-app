import type { CSSProperties, ReactNode } from 'react';
import type { Card, DeckStyle } from '../core/cards';
import { sameCard } from '../core/cards';
import type { Play } from '../games/schieber/rules';
import { CardView } from './CardView';
import { ownName, usePlayerNames } from './playerNames';
import { FeltHead } from './session';

export const POS = ['bottom', 'right', 'top', 'left'];

interface Props {
  style: DeckStyle;
  /** seat -> position; default 4 seats bottom/right/top/left */
  positions?: string[];
  handSizes: number[];
  myHand: Card[];
  legal: Card[];
  onPlay: (c: Card) => void;
  trickPlays: Play[];
  activeSeat: number | null;
  seatLabel: (seat: number) => ReactNode;
  bubbles: Record<number, string>;
  lastTrickButton: boolean;
  onShowLast: (show: boolean) => void;
  handPoints?: ReactNode;
  myInfo?: ReactNode;
  /** highlighted cards in my hand (e.g. cards chosen to lay away) */
  selected?: Card[];
  /** content in the middle of the felt when no trick is shown (e.g. talon) */
  center?: ReactNode;
  /** 'trick' (default): big played cards in a seat grid; 'center': opponents around a center area (games without tricks) */
  layout?: 'trick' | 'center';
}

/** Order of the seats in the 2-row table grid: bottom row (you first, then counterclockwise to the right), top row from left to right. */
function gridRows(n: number): { bottom: number[]; top: number[] } {
  const b = Math.floor(n / 2);
  const bottom = Array.from({ length: b }, (_, i) => i);
  const top = Array.from({ length: n - b }, (_, i) => n - 1 - i);
  return { bottom, top };
}

/** Shared felt + hand layout for Jass tables (seat 0 = you, play order counterclockwise). */
export function TableBody(p: Props) {
  usePlayerNames();
  const pos = p.positions ?? POS;
  const n = pos.length;
  const playOf = (s: number) => p.trickPlays.find((pl) => pl.player === s);
  const lastBtn = p.lastTrickButton && (
    <button className="last-btn" onPointerDown={() => p.onShowLast(true)} onPointerUp={() => p.onShowLast(false)} onPointerLeave={() => p.onShowLast(false)} onContextMenu={(e) => e.preventDefault()}>
      Letzter Stich
    </button>
  );
  const cell = (s: number, row: 'top' | 'bottom') => {
    const pl = playOf(s);
    return (
      <div key={s} className={`seat-cell ${row} ${p.activeSeat === s ? 'active' : ''}`}>
        <div className="seat-label">{s === 0 ? <span className="me-name">{ownName()}</span> : p.seatLabel(s)}</div>
        <div className="seat-card">
          {pl && <div className="trick-card"><CardView card={pl.card} style={p.style} width="100%" /></div>}
          {p.bubbles[s] && <div className="bubble">{p.bubbles[s]}</div>}
        </div>
      </div>
    );
  };
  const { bottom, top } = gridRows(n);
  const handN = p.myHand.length;

  return (
    <>
      {p.layout === 'center' ? (
        <div className="felt">
          <FeltHead />
          {pos.map((_, s) => s).filter((s) => s > 0).map((s) => (
            <div key={s} className={`opp opp-${pos[s]} ${p.activeSeat === s ? 'active' : ''}`}>
              <div className="opp-cards">
                {Array.from({ length: p.handSizes[s] }).map((_, i) => <CardView key={i} faceDown style={p.style} width={pos[s] === 'top' ? 26 : 22} />)}
              </div>
              <div className="opp-name">{p.seatLabel(s)}</div>
              {p.bubbles[s] && <div className="bubble">{p.bubbles[s]}</div>}
            </div>
          ))}
          <div className="trick">
            {p.center && <div className="felt-center">{p.center}</div>}
            {lastBtn}
          </div>
          {p.handPoints && <div className="hand-points">{p.handPoints}</div>}
          {p.bubbles[0] && <div className="bubble me">{p.bubbles[0]}</div>}
        </div>
      ) : (
        <div className="felt felt-grid">
          <FeltHead />
          <div className="seat-grid">
            <div className="seat-row top" style={{ '--cnt': top.length } as CSSProperties}>{top.map((s) => cell(s, 'top'))}</div>
            <div className="seat-row bottom" style={{ '--cnt': bottom.length } as CSSProperties}>{bottom.map((s) => cell(s, 'bottom'))}</div>
            <div className="cross-h" />
            {p.center && p.trickPlays.length === 0 && <div className="grid-center">{p.center}</div>}
          </div>
          {(p.handPoints || lastBtn) && <div className="felt-foot">{p.handPoints && <div className="hand-points">{p.handPoints}</div>}{lastBtn}</div>}
        </div>
      )}
      <div className={`my-area ${p.activeSeat === 0 ? 'active' : ''}`}>
        <div className="my-info">
          {p.activeSeat === 0 && <span className="your-turn">Du bist dran</span>}
          {p.myInfo}
        </div>
        <div className="my-hand" style={{ '--n': Math.max(handN, 1) } as CSSProperties}>
          {p.myHand.map((c) => {
            const ok = p.legal.some((l) => sameCard(l, c));
            return (
              <CardView key={`${c.suit}${c.rank}`} card={c} style={p.style} width="var(--card-w)" playable={ok} dimmed={p.legal.length > 0 && !ok} className={p.selected?.some((x) => sameCard(x, c)) ? 'selected' : ''} onClick={() => p.onPlay(c)} />
            );
          })}
        </div>
      </div>
    </>
  );
}
