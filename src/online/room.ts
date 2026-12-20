// Online-Raum (gleiches Konzept wie die Thousand-App): Gastgeber-Browser ist Schiedsrichter.
// Datenmodell (Realtime Database, alles unter "jass/", geteilt mit dem Thousand-Projekt):
//   jass/rooms/{code}         host, created, status, game, meta (JSON), members/{uid}, ready/{uid}
//   jass/views/{code}/{uid}   Spielstand für diesen Gast, fremde Karten entfernt (JSON-String)
//   jass/hostState/{code}     vollständiger Spielstand, nur Gastgeber (Fortsetzen nach Neuladen)
//   jass/actions/{code}/{id}  Züge der Gäste {uid, a (JSON), ts}; Gastgeber prüft, wendet an, löscht
// Spielstände werden als JSON-String gespeichert, weil die Datenbank leere Listen und null verwirft.
import { connect, type Fb } from './firebase';

/** Spielstand und Züge sind pro Jassart verschieden; hier nur als JSON-Daten behandelt. */
type GameState = unknown;
type Action = unknown;

const P = 'jass';

export interface Member {
  name: string;
  joined: number;
  online: boolean;
}

export interface RoomMeta {
  /** Jassart (z. B. 'schieber') */
  game: string;
  /** uid pro Platz, null = Computer. */
  seats: (string | null)[];
  names: string[];
  /** Computer-Stärke pro Platz (null = Mensch) */
  levels: (number | null)[];
  /** Regeln des Gastgebers */
  config: unknown;
  /** Zählt hoch bei jeder neuen Partie im Raum (Revanche). */
  gameNo: number;
}

export interface Room {
  code: string;
  host: string;
  created: number;
  status: 'lobby' | 'playing';
  game: string;
  meta: RoomMeta | null;
  members: Record<string, Member>;
  /** uid → dealNo, für den «Nächste Runde» gedrückt wurde. */
  ready: Record<string, number>;
  /** Partie von einem Teilnehmer abgebrochen. */
  aborted: { by: string } | null;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0/O/1/I
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function randomCode(): string {
  const b = new Uint32Array(6);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join('');
}

function parseRoom(code: string, v: any): Room | null {
  if (!v) return null;
  return {
    code,
    host: v.host,
    created: v.created ?? 0,
    status: v.status ?? 'lobby',
    game: v.game ?? 'schieber',
    meta: v.meta ? (JSON.parse(v.meta) as RoomMeta) : null,
    members: v.members ?? {},
    ready: v.ready ?? {},
    aborted: v.aborted ?? null,
  };
}

/** Anwesenheit: online=true, beim Verbindungsabbruch automatisch false. */
async function presence(fb: Fb, code: string, name: string) {
  const { ref, set, update, onDisconnect, serverTimestamp, get } = fb.rtdb;
  const mRef = ref(fb.db, `${P}/rooms/${code}/members/${fb.uid}`);
  const existing = await get(mRef);
  if (existing.exists()) await update(mRef, { name, online: true });
  else await set(mRef, { name, joined: serverTimestamp(), online: true });
  // Erst nach dem Eintrag registrieren (Regel verlangt einen Namen).
  await onDisconnect(ref(fb.db, `${P}/rooms/${code}/members/${fb.uid}/online`)).set(false);
}

export async function createRoom(name: string, game: string): Promise<string> {
  const fb = await connect();
  const { ref, runTransaction, serverTimestamp } = fb.rtdb;
  for (let i = 0; i < 5; i++) {
    const code = randomCode();
    const r = await runTransaction(ref(fb.db, `${P}/rooms/${code}`), (cur) =>
      cur ? undefined : { host: fb.uid, created: serverTimestamp(), status: 'lobby', game },
    );
    if (r.committed) {
      await presence(fb, code, name);
      return code;
    }
  }
  throw new Error('code');
}

export type JoinError = 'notFound' | 'full' | 'started';

export async function joinRoom(code: string, name: string, maxPlayers = 4): Promise<JoinError | null> {
  const fb = await connect();
  const { ref, get } = fb.rtdb;
  const room = parseRoom(code, (await get(ref(fb.db, `${P}/rooms/${code}`))).val());
  if (!room) return 'notFound';
  const isMember = !!room.members[fb.uid];
  if (!isMember) {
    if (room.status === 'playing') return 'started';
    if (Object.keys(room.members).length >= maxPlayers) return 'full';
  }
  await presence(fb, code, name);
  return null;
}

/** Nach Neuladen der Seite wieder als anwesend melden (nur wenn schon Mitglied). */
export async function rejoin(code: string): Promise<void> {
  const fb = await connect();
  const m = (await fb.rtdb.get(fb.rtdb.ref(fb.db, `${P}/rooms/${code}/members/${fb.uid}`))).val();
  if (m?.name) await presence(fb, code, m.name);
}

export async function watchRoom(code: string, cb: (r: Room | null) => void): Promise<() => void> {
  const fb = await connect();
  return fb.rtdb.onValue(fb.rtdb.ref(fb.db, `${P}/rooms/${code}`), (s) => cb(parseRoom(code, s.val())));
}

export async function myUid(): Promise<string> {
  return (await connect()).uid;
}

// ---------------------------------------------------------------- Gastgeber

export async function startRoom(code: string, meta: RoomMeta, state: GameState): Promise<void> {
  const fb = await connect();
  const { ref, update } = fb.rtdb;
  await update(ref(fb.db), {
    [`${P}/hostState/${code}`]: JSON.stringify(state),
    [`${P}/rooms/${code}/meta`]: JSON.stringify(meta),
    [`${P}/rooms/${code}/status`]: 'playing',
    [`${P}/rooms/${code}/ready`]: null,
  });
}

/** Spielstand veröffentlichen: voll für den Gastgeber, bereinigt für jeden Gast. */
export async function publish(code: string, full: GameState, views: Record<string, GameState>): Promise<void> {
  const fb = await connect();
  const upd: Record<string, unknown> = { [`${P}/hostState/${code}`]: JSON.stringify(full) };
  for (const [uid, v] of Object.entries(views)) upd[`${P}/views/${code}/${uid}`] = JSON.stringify(v);
  await fb.rtdb.update(fb.rtdb.ref(fb.db), upd);
}

export async function loadHostState(code: string): Promise<GameState | null> {
  const fb = await connect();
  const v = (await fb.rtdb.get(fb.rtdb.ref(fb.db, `${P}/hostState/${code}`))).val();
  return v ? (JSON.parse(v) as GameState) : null;
}

/** Züge der Gäste empfangen. Jeder Zug wird nach dem Lesen gelöscht. */
export async function onActions(code: string, cb: (uid: string, a: Action) => void): Promise<() => void> {
  const fb = await connect();
  const { ref, onChildAdded, remove } = fb.rtdb;
  return onChildAdded(ref(fb.db, `${P}/actions/${code}`), (snap) => {
    const v = snap.val();
    remove(snap.ref);
    try {
      cb(v.uid, JSON.parse(v.a) as Action);
    } catch {
      /* kaputte Nachricht ignorieren */
    }
  });
}

export async function deleteRoom(code: string): Promise<void> {
  const fb = await connect();
  await fb.rtdb.update(fb.rtdb.ref(fb.db), {
    [`${P}/rooms/${code}`]: null,
    [`${P}/views/${code}`]: null,
    [`${P}/hostState/${code}`]: null,
    [`${P}/actions/${code}`]: null,
  });
}

export async function kickMember(code: string, uid: string): Promise<void> {
  const fb = await connect();
  await fb.rtdb.remove(fb.rtdb.ref(fb.db, `${P}/rooms/${code}/members/${uid}`));
}

// ---------------------------------------------------------------- Gast

export async function watchView(code: string, cb: (s: GameState | null) => void): Promise<() => void> {
  const fb = await connect();
  return fb.rtdb.onValue(fb.rtdb.ref(fb.db, `${P}/views/${code}/${fb.uid}`), (s) => {
    const v = s.val();
    cb(v ? (JSON.parse(v) as GameState) : null);
  });
}

export async function sendAction(code: string, a: Action): Promise<void> {
  const fb = await connect();
  const { ref, push, serverTimestamp } = fb.rtdb;
  await push(ref(fb.db, `${P}/actions/${code}`), { uid: fb.uid, a: JSON.stringify(a), ts: serverTimestamp() });
}

/** «Nächste Runde» gedrückt (alle Spieler inkl. Gastgeber). */
export async function setReady(code: string, dealNo: number): Promise<void> {
  const fb = await connect();
  await fb.rtdb.set(fb.rtdb.ref(fb.db, `${P}/rooms/${code}/ready/${fb.uid}`), dealNo);
}

/** Partie für alle abbrechen (jeder Teilnehmer darf, auch wenn der Gastgeber weg ist). */
export async function abortRoom(code: string, by: string): Promise<void> {
  const fb = await connect();
  await fb.rtdb.set(fb.rtdb.ref(fb.db, `${P}/rooms/${code}/aborted`), { by: by.slice(0, 24) });
}

export async function leaveRoom(code: string): Promise<void> {
  const fb = await connect();
  await fb.rtdb.update(fb.rtdb.ref(fb.db, `${P}/rooms/${code}/members/${fb.uid}`), { online: false });
}

// ---------------------------------------------------------------- lokal merken (Fortsetzen)

const K_ONLINE = 'jass.online.v1';
export interface OnlineSlot {
  code: string;
  role: 'host' | 'guest';
}
export function loadSlot(): OnlineSlot | null {
  try {
    const v = localStorage.getItem(K_ONLINE);
    return v ? (JSON.parse(v) as OnlineSlot) : null;
  } catch {
    return null;
  }
}
export function saveSlot(s: OnlineSlot | null) {
  try {
    if (s) localStorage.setItem(K_ONLINE, JSON.stringify(s));
    else localStorage.removeItem(K_ONLINE);
  } catch {
    /* ignorieren */
  }
}
