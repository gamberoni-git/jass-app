import type { CSSProperties, ReactNode } from 'react';
import type { Card, DeckStyle } from '../core/cards';
import { sameCard } from '../core/cards';
import type { Play } from '../games/schieber/rules';
import { CardView } from './CardView';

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
}

/** Shared felt + hand layout for 4-player Jass tables (seat 0 = you, play order counterclockwise). */
export function TableBody(p: Props) {
  const pos = p.positions ?? POS;
  return (
    <>
      <div className="felt">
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
          {p.center && p.trickPlays.length === 0 && <div className="felt-center">{p.center}</div>}
          {p.trickPlays.map((pl) => (
            <div key={pl.player} className={`trick-card at-${pos[pl.player]}`}>
              <CardView card={pl.card} style={p.style} width={58} />
            </div>
          ))}
          {p.lastTrickButton && (
            <button className="last-btn" onPointerDown={() => p.onShowLast(true)} onPointerUp={() => p.onShowLast(false)} onPointerLeave={() => p.onShowLast(false)}>
              Letzter Stich
            </button>
          )}
        </div>
        {p.handPoints && <div className="hand-points">{p.handPoints}</div>}
        {p.bubbles[0] && <div className="bubble me">{p.bubbles[0]}</div>}
      </div>
      <div className={`my-area ${p.activeSeat === 0 ? 'active' : ''}`}>
        <div className="my-info">
          {p.activeSeat === 0 && <span className="your-turn">Du bist dran</span>}
          {p.myInfo}
        </div>
        <div className="my-hand" style={p.myHand.length > 9 ? ({ '--card-w': `min(${(96 / (1 + 0.58 * (p.myHand.length - 1))).toFixed(1)}vw, 92px, 15dvh)` } as CSSProperties) : undefined}>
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
