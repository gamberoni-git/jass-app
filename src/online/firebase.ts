// Firebase (Spark, free): anonymous sign-in + Realtime Database. Loaded only when the online
// mode is opened (dynamic import), so the offline app stays small and needs no network.
import type { FirebaseApp, FirebaseOptions } from 'firebase/app';
import type { Database } from 'firebase/database';
import { FIREBASE_PROJECT, FIREBASE_WEB_CONFIG } from './config';

export interface Fb {
  app: FirebaseApp;
  db: Database;
  uid: string;
  rtdb: typeof import('firebase/database');
}

let pending: Promise<Fb> | null = null;

async function loadConfig(): Promise<FirebaseOptions> {
  const env = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined;
  if (env) return JSON.parse(env);
  if (FIREBASE_WEB_CONFIG.apiKey) return FIREBASE_WEB_CONFIG;
  const res = await fetch(`https://${FIREBASE_PROJECT}.web.app/__/firebase/init.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error('config');
  return { ...FIREBASE_WEB_CONFIG, ...((await res.json()) as FirebaseOptions), databaseURL: FIREBASE_WEB_CONFIG.databaseURL };
}

export function connect(): Promise<Fb> {
  if (!pending) {
    pending = (async () => {
      const [{ initializeApp }, auth, rtdb] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/database')]);
      const app = initializeApp(await loadConfig(), 'jass');
      const db = rtdb.getDatabase(app);
      const emu = import.meta.env.VITE_FIREBASE_EMULATOR as string | undefined;
      const a = auth.getAuth(app);
      if (emu) {
        const [host, port] = emu.split(':');
        rtdb.connectDatabaseEmulator(db, host, Number(port));
        auth.connectAuthEmulator(a, `http://${import.meta.env.VITE_FIREBASE_AUTH_EMULATOR ?? 'localhost:9099'}`, { disableWarnings: true });
      }
      await auth.setPersistence(a, auth.browserLocalPersistence);
      const user = a.currentUser ?? (await new Promise<import('firebase/auth').User | null>((res) => { const off = auth.onAuthStateChanged(a, (u) => { off(); res(u); }); }));
      const uid = user?.uid ?? (await auth.signInAnonymously(a)).user.uid;
      const fb = { app, db, uid, rtdb };
      if (import.meta.env.DEV) (window as unknown as { __fb: Fb }).__fb = fb;
      return fb;
    })();
    pending.catch(() => (pending = null));
  }
  return pending;
}
