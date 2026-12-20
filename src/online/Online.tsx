// Online-Modus (gleiches Konzept wie die Thousand-App): Raum erstellen/beitreten, Warteraum,
// Partie als Gastgeber oder Gast. Der Gastgeber-Browser rechnet die Partie (Regeln + Computer)
// und schickt jedem Gast nur dessen bereinigten Spielstand. Gäste schicken nur ihre Züge.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DeckStyle } from '../core/cards';
import type { AiLevel, SchieberConfig, SchieberGame } from '../games/schieber/state';
import { newGame, normalizeConfig, DEFAULT_CONFIG } from '../games/schieber/state';
import { redactFor, useRemoteSchieber, useSchieberEngine, type Bubble, type SchieberAction } from '../games/schieber/engine';
import { SchieberView } from '../games/schieber/SchieberTable';
import { LEVEL_NAMES } from '../games/schieber/labels';
import { ownName, setCustomName } from '../ui/playerNames';
import { GameSession } from '../ui/session';
import {
  abortRoom, CODE_RE, createRoom, deleteRoom, joinRoom, kickMember, leaveRoom, loadHostState, loadSlot, myUid,
  normalizeCode, onActions, publish, rejoin, saveSlot, sendAction, setReady, startRoom, watchRoom, watchView,
  type Room, type RoomMeta,
} from './room';

/** Jassarten, die online schon spielbar sind. */
export const ONLINE_GAMES: { id: string; name: string; players: number }[] = [{ id: 'schieber', name: 'Schieber', players: 4 }];

const BOT_NAMES = ['Heiri', 'Vreni', 'Ruedi'];
/** Platz relativ zum Gastgeber (Platz 0). Spielreihenfolge gegen den Uhrzeigersinn. */
const SEAT_POS = ['Gastgeber', 'Rechts', 'Partner', 'Links'];

function loadSchieberSetup(): { style: DeckStyle; config: SchieberConfig } {
  try {
    const s = localStorage.getItem('jass.schieber.setup');
    if (s) { const v = JSON.parse(s); return { style: v.style ?? 'de', config: normalizeConfig(v.config ?? {}) }; }
  } catch { /* ignore */ }
  return { style: 'de', config: DEFAULT_CONFIG };
}

const errText = (e: unknown) => String((e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? e);

interface Props {
  joinCode: string | null;
  onExit: () => void;
  /** Regeln der Jassart einstellen (öffnet das normale Setup) */
  onRules: (game: string) => void;
}

export function Online(props: Props) {
  const [code, setCode] = useState<string | null>(() => (props.joinCode && props.joinCode !== loadSlot()?.code ? null : loadSlot()?.code ?? null));
  const [uid, setUid] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState(props.joinCode);

  useEffect(() => {
    myUid().then(setUid).catch((e) => setErr(`Verbindung fehlgeschlagen (${errText(e)}).`));
  }, []);

  if (err) return <Page title="Online spielen" onBack={props.onExit}><p className="error">{err}</p></Page>;
  if (!uid) return <Page title="Online spielen" onBack={props.onExit}><p className="muted">Verbinde …</p></Page>;
  if (!code) {
    return <JoinOrCreate {...props} joinCode={joinCode} onRoom={(c, role) => { saveSlot({ code: c, role }); setCode(c); }} />;
  }
  return <RoomScreen {...props} code={code} uid={uid} onLeft={() => { saveSlot(null); setJoinCode(null); setCode(null); }} />;
}

function Page(p: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="setup online">
      <button className="link" onClick={p.onBack}>← Zurück</button>
      <h2>{p.title}</h2>
      {p.children}
    </div>
  );
}

function JoinOrCreate(props: Props & { onRoom: (code: string, role: 'host' | 'guest') => void }) {
  const [name, setName] = useState(ownName() === 'Du' ? '' : ownName());
  const [code, setCode] = useState(props.joinCode ?? '');
  const [game, setGame] = useState(ONLINE_GAMES[0].id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const nm = () => (name.trim() || 'Gast').slice(0, 16);
  const remember = () => { if (name.trim()) setCustomName('Du', name.trim()); };

  const create = async () => {
    setBusy(true); setErr(null);
    try { remember(); props.onRoom(await createRoom(nm(), game), 'host'); } catch (e) { setErr(`Verbindung fehlgeschlagen (${errText(e)}).`); }
    setBusy(false);
  };
  const join = async () => {
    const c = normalizeCode(code);
    if (!CODE_RE.test(c)) return setErr('Raum nicht gefunden.');
    setBusy(true); setErr(null);
    try {
      remember();
      const e = await joinRoom(c, nm(), 4);
      if (e) setErr({ notFound: 'Raum nicht gefunden.', full: 'Der Tisch ist voll.', started: 'Die Partie läuft schon.' }[e]);
      else props.onRoom(c, 'guest');
    } catch (e) { setErr(`Verbindung fehlgeschlagen (${errText(e)}).`); }
    setBusy(false);
  };

  return (
    <Page title="Online spielen" onBack={props.onExit}>
      <p className="muted">Mit Freunden an einem Tisch spielen: Einer erstellt einen Raum und schickt den Link. Freie Plätze spielt der Computer.</p>
      <section>
        <h3>Dein Name</h3>
        <input className="text-input" value={name} maxLength={16} placeholder="Name" onChange={(e) => setName(e.target.value)} />
      </section>
      {!props.joinCode && (
        <section>
          <h3>Neuer Tisch</h3>
          <div className="seg small">
            {ONLINE_GAMES.map((g) => <button key={g.id} className={game === g.id ? 'on' : ''} onClick={() => setGame(g.id)}>{g.name}</button>)}
          </div>
          <p className="muted">Weitere Jassarten folgen. Es gelten deine Regeln aus den {ONLINE_GAMES.find((g) => g.id === game)!.name}-Einstellungen. <button className="link" onClick={() => props.onRules(game)}>Regeln ansehen</button></p>
          <button className="primary" disabled={busy} onClick={create}>Raum erstellen</button>
        </section>
      )}
      <section>
        <h3>{props.joinCode ? 'Einladung' : 'Oder beitreten'}</h3>
        <input className="text-input code" value={code} maxLength={7} autoCapitalize="characters" autoComplete="off" placeholder="Code, z. B. ABC234" onChange={(e) => setCode(normalizeCode(e.target.value))} />
        <button className={props.joinCode ? 'primary' : 'secondary'} disabled={busy || code.length !== 6} onClick={join}>Beitreten</button>
      </section>
      {err && <p className="error">{err}</p>}
    </Page>
  );
}

function RoomScreen(props: Props & { code: string; uid: string; onLeft: () => void }) {
  const { code, uid } = props;
  const [room, setRoom] = useState<Room | null | undefined>(undefined);

  useEffect(() => {
    let off: (() => void) | undefined;
    let live = true;
    watchRoom(code, setRoom).then((o) => { if (live) off = o; else o(); });
    rejoin(code).catch(() => {});
    return () => { live = false; off?.(); };
  }, [code]);

  const title = `Tisch ${code}`;
  if (room === undefined) return <Page title={title} onBack={props.onExit}><p className="muted">Verbinde …</p></Page>;
  if (room === null || (!room.members[uid] && room.host !== uid)) {
    return (
      <Page title={title} onBack={props.onLeft}>
        <p className="error">{room === null ? 'Dieser Tisch existiert nicht mehr.' : 'Du bist nicht (mehr) an diesem Tisch.'}</p>
        <button className="primary" onClick={props.onLeft}>OK</button>
      </Page>
    );
  }
  const isHost = room.host === uid;
  if (room.aborted) {
    const done = () => (isHost ? deleteRoom(code) : leaveRoom(code)).catch(() => {}).then(props.onLeft);
    return (
      <Page title={title} onBack={done}>
        <p>{room.aborted.by} hat die Partie abgebrochen.</p>
        <button className="primary" onClick={done}>OK</button>
      </Page>
    );
  }
  if (room.status === 'lobby' || !room.meta) return <Lobby {...props} room={room} isHost={isHost} />;
  if (isHost) return <HostGame {...props} room={room} meta={room.meta} />;
  const seat = room.meta.seats.indexOf(uid);
  if (seat < 0) {
    return (
      <Page title={title} onBack={props.onExit}>
        <p className="muted">Die Partie läuft ohne dich.</p>
        <button className="secondary" onClick={() => leaveRoom(code).then(props.onLeft)}>Tisch verlassen</button>
      </Page>
    );
  }
  return <GuestGame {...props} room={room} meta={room.meta} me={seat} />;
}

function membersSorted(room: Room): [string, Room['members'][string]][] {
  return Object.entries(room.members).sort((a, b) => (a[0] === room.host ? -1 : b[0] === room.host ? 1 : a[1].joined - b[1].joined));
}

function shareUrl(code: string): string {
  const u = new URL(location.href);
  u.search = `?join=${code}`;
  u.hash = '';
  return u.toString();
}

/** Standard-Sitzordnung: erster Gast wird Partner, dann rechts, dann links. */
const DEFAULT_ORDER = [2, 1, 3];

function Lobby(props: Props & { code: string; uid: string; room: Room; isHost: boolean; onLeft: () => void }) {
  const { code, room, isHost } = props;
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const members = membersSorted(room);
  const guests = members.filter(([id]) => id !== room.host).slice(0, 3);
  const hostName = room.members[room.host]?.name ?? '';
  const gameName = ONLINE_GAMES.find((g) => g.id === room.game)?.name ?? room.game;
  // Sitzwahl des Gastgebers: uid → Platz
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const setup = useMemo(() => loadSchieberSetup(), []);

  const seats: (string | null)[] = [room.host, null, null, null];
  const want = guests.map(([id], i) => [id, chosen[id] ?? DEFAULT_ORDER[i]] as const);
  for (const [id, s] of want) if (!seats[s]) seats[s] = id;
  for (const [id] of want) if (!seats.includes(id)) { const f = DEFAULT_ORDER.find((s) => !seats[s]); if (f !== undefined) seats[f] = id; }

  const move = (id: string, to: number) => {
    const from = seats.indexOf(id);
    const other = seats[to];
    const next = { ...chosen, [id]: to };
    if (other && other !== room.host) next[other] = from;
    setChosen(next);
  };

  const share = async () => {
    const url = shareUrl(code);
    try {
      if (navigator.share) await navigator.share({ title: 'Jass', text: `Komm an meinen Jasstisch (${gameName}): ${url}` });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
    } catch { /* abgebrochen */ }
  };

  const start = async () => {
    setBusy(true);
    let b = 0;
    const names = seats.map((u, i) => (u ? room.members[u]?.name ?? '?' : BOT_NAMES[b++] ?? `Computer ${i}`));
    const levels = seats.map((u, i) => (u ? null : setup.config.aiLevel[i - 1]));
    const meta: RoomMeta = { game: room.game, seats, names, levels, config: setup.config, gameNo: (room.meta?.gameNo ?? 0) + 1 };
    try { await startRoom(code, meta, newGame(setup.config)); } catch { /* Anzeige bleibt im Warteraum */ }
    setBusy(false);
  };

  return (
    <Page title={`${gameName} online`} onBack={props.onExit}>
      <div className="room-code">{code}</div>
      <button className="primary" onClick={share}>{copied ? 'Link kopiert ✓' : 'Einladungslink teilen'}</button>
      <section>
        <h3>Am Tisch</h3>
        <ul className="members">
          {[0, 2, 1, 3].map((s) => {
            const u = seats[s];
            const m = u ? room.members[u] : null;
            return (
              <li key={s}>
                <span className={`dot ${m ? (m.online ? 'on' : '') : 'bot'}`} />
                <span className="pos">{SEAT_POS[s]}</span>
                <span className="nm">{m ? m.name : `Computer · ${LEVEL_NAMES[setup.config.aiLevel[s - 1]]}`}</span>
                {m && !m.online && <small> offline</small>}
                {isHost && u && u !== room.host && (
                  <>
                    <select value={s} onChange={(e) => move(u, Number(e.target.value))}>
                      {[2, 1, 3].map((t) => <option key={t} value={t}>{SEAT_POS[t]}</option>)}
                    </select>
                    <button className="secondary sm" onClick={() => kickMember(code, u)}>✕</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {members.length > 4 && <p className="muted">Mehr als 4 Personen im Raum: die zuletzt Gekommenen schauen nur zu.</p>}
      </section>
      {isHost ? (
        <>
          <p className="muted">Es gelten deine Schieber-Regeln{setup.config.endBy === 'points' ? ` (bis ${setup.config.target})` : ` (${setup.config.rounds} Runden)`}. Partner sitzt gegenüber.</p>
          <button className="primary" disabled={busy || guests.length < 1} onClick={start}>Partie starten</button>
          {guests.length < 1 && <p className="muted">Warte auf mindestens einen Freund …</p>}
          <button className="secondary" onClick={() => deleteRoom(code).then(props.onLeft)}>Tisch schliessen</button>
        </>
      ) : (
        <>
          <p className="muted">Warte, bis {hostName} die Partie startet …</p>
          <button className="secondary" onClick={() => leaveRoom(code).then(() => kickMember(code, props.uid).catch(() => {})).then(props.onLeft)}>Tisch verlassen</button>
        </>
      )}
    </Page>
  );
}

function offlineNames(room: Room, meta: RoomMeta, exceptUid: string): string[] {
  return meta.seats.flatMap((u, i) => (u && u !== exceptUid && room.members[u] && !room.members[u].online ? [meta.names[i]] : []));
}

function notReady(room: Room, meta: RoomMeta, handNo: number): string[] {
  return meta.seats.flatMap((u, i) => (u && room.ready[u] !== handNo ? [meta.names[i]] : []));
}

/** Was ein Gast bekommt: sein Spielstand plus die Sprechblasen des letzten Zugs. */
interface View { g: SchieberGame; b: Bubble[]; n: number }

// ---------------------------------------------------------------- Gastgeber

function HostGame(props: Props & { code: string; uid: string; room: Room; meta: RoomMeta; onLeft: () => void }) {
  const { code, meta } = props;
  const [loaded, setLoaded] = useState<{ gameNo: number; g: SchieberGame } | null>(null);
  useEffect(() => {
    let live = true;
    const gameNo = meta.gameNo;
    loadHostState(code).then((s) => live && setLoaded({ gameNo, g: (s as SchieberGame | null) ?? newGame(meta.config as SchieberConfig) }));
    return () => { live = false; };
  }, [code, meta.gameNo, meta.config]);
  if (!loaded || loaded.gameNo !== meta.gameNo) return <Page title={`Tisch ${code}`} onBack={props.onExit}><p className="muted">Verbinde …</p></Page>;
  return <HostTable key={meta.gameNo} {...props} initial={loaded.g} />;
}

function HostTable(props: Props & { code: string; uid: string; room: Room; meta: RoomMeta; initial: SchieberGame; onLeft: () => void }) {
  const { code, meta, room, uid } = props;
  const me = meta.seats.indexOf(uid);
  const style = useMemo(() => loadSchieberSetup().style, []);
  const pendingBubbles = useRef<Bubble[]>([]);
  const counter = useRef(0);
  const { g, pause, bubbles, act } = useSchieberEngine({
    config: meta.config as SchieberConfig,
    initial: props.initial,
    style,
    isBot: (s) => meta.seats[s] === null,
    level: (s) => (meta.levels[s] ?? 2) as AiLevel,
    onUpdate: (_g, bs) => { pendingBubbles.current.push(...bs); },
  });
  const actRef = useRef(act);
  actRef.current = act;

  // Jeden neuen Stand veröffentlichen: voll für mich, bereinigt pro Gast.
  useEffect(() => {
    const b = pendingBubbles.current;
    pendingBubbles.current = [];
    const n = ++counter.current;
    const views: Record<string, View> = {};
    meta.seats.forEach((u, s) => { if (u && u !== uid) views[u] = { g: redactFor(g, s), b, n }; });
    publish(code, g, views).catch(() => {});
  }, [g, code, meta, uid]);

  // Züge der Gäste: Platz muss zur uid passen, sonst verwerfen.
  useEffect(() => {
    let off: (() => void) | undefined;
    let live = true;
    onActions(code, (from, a) => {
      const seat = meta.seats.indexOf(from);
      const act = a as SchieberAction;
      if (seat < 0 || from === uid || act.type === 'next' || act.type === 'restart') return;
      actRef.current(seat, act);
    }).then((o) => { if (live) off = o; else o(); });
    return () => { live = false; off?.(); };
  }, [code, meta, uid]);

  // Nächstes Spiel, sobald alle Menschen bereit sind.
  useEffect(() => {
    if (g.phase === 'handEnd' && notReady(room, meta, g.handNo).length === 0) actRef.current(me, { type: 'next' });
  }, [room, meta, g.phase, g.handNo, me]);

  const dispatch = (a: SchieberAction) => {
    if (a.type === 'next') { setReady(code, g.handNo).catch(() => {}); return; }
    act(me, a);
  };
  const waiting = g.phase === 'handEnd' && room.ready[uid] === g.handNo ? notReady(room, meta, g.handNo) : [];
  const off = offlineNames(room, meta, uid);
  const rematch = () => { startRoom(code, { ...meta, gameNo: meta.gameNo + 1 }, newGame(meta.config as SchieberConfig)).catch(() => {}); };

  return (
    <GameSession game="schieber">
    <SchieberView
      g={g} me={me} names={meta.names} levelOf={(s) => (meta.levels[s] ?? null) as AiLevel | null}
      style={style} pause={pause} bubbles={bubbles} act={dispatch} onExit={props.onExit}
      online={{
        banner: off.length ? `${off.join(', ')} offline – das Spiel wartet` : `Tisch ${code}`,
        nextHint: waiting.length ? `Warte auf ${waiting.join(', ')} …` : null,
        onNewGame: g.phase === 'gameOver' ? rematch : null,
        onAbort: () => { abortRoom(code, meta.names[me]).catch(() => {}); },
      }}
    />
    </GameSession>
  );
}

// ---------------------------------------------------------------- Gast

function GuestGame(props: Props & { code: string; uid: string; room: Room; meta: RoomMeta; me: number; onLeft: () => void }) {
  const { code } = props;
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    let off: (() => void) | undefined;
    let live = true;
    watchView(code, (v) => setView(v as View | null)).then((o) => { if (live) off = o; else o(); });
    return () => { live = false; off?.(); };
  }, [code]);
  if (!view) return <Page title={`Tisch ${code}`} onBack={props.onExit}><p className="muted">Verbinde …</p></Page>;
  return <GuestTable {...props} view={view} />;
}

function GuestTable(props: Props & { code: string; uid: string; room: Room; meta: RoomMeta; me: number; view: View; onLeft: () => void }) {
  const { code, meta, room, uid, me, view } = props;
  const style = useMemo(() => loadSchieberSetup().style, []);
  const { g, pause, bubbles, receive } = useRemoteSchieber(view.g);
  const lastN = useRef(0);
  useEffect(() => {
    if (view.n === lastN.current) return;
    // Erste Ansicht (z. B. nach Neuladen) ohne alte Sprechblasen übernehmen.
    receive(view.g, lastN.current === 0 ? [] : view.b);
    lastN.current = view.n;
  }, [view, receive]);

  const dispatch = (a: SchieberAction) => {
    if (a.type === 'next') { setReady(code, g.handNo).catch(() => {}); return; }
    if (a.type === 'restart') return;
    sendAction(code, a).catch(() => {});
  };
  const hostName = room.members[room.host]?.name ?? '';
  const hostOff = room.members[room.host] && !room.members[room.host].online;
  const off = offlineNames(room, meta, uid);
  const waiting = g.phase === 'handEnd' && room.ready[uid] === g.handNo ? notReady(room, meta, g.handNo) : [];
  return (
    <GameSession game="schieber">
    <SchieberView
      g={g} me={me} names={meta.names} levelOf={(s) => (meta.levels[s] ?? null) as AiLevel | null}
      style={style} pause={pause} bubbles={bubbles} act={dispatch} onExit={props.onExit}
      online={{
        banner: hostOff ? `${hostName} (Gastgeber) ist offline – das Spiel wartet` : off.length ? `${off.join(', ')} offline – das Spiel wartet` : `Tisch ${code}`,
        nextHint: waiting.length ? `Warte auf ${waiting.join(', ')} …` : null,
        onNewGame: null,
        onAbort: () => { abortRoom(code, meta.names[me]).catch(() => {}); },
      }}
    />
    </GameSession>
  );
}
