import type { FirebaseOptions } from 'firebase/app';

/**
 * Firebase project shared with the Thousand app (thousand-78171, Spark plan, free).
 * The web config is public by design; access is protected by the database rules
 * (see database.rules.json, path "jass/…").
 */
export const FIREBASE_PROJECT = 'thousand-78171';
export const FIREBASE_WEB_CONFIG: FirebaseOptions = {
  apiKey: 'AIzaSyDTDBDyMGCBe75UqykFjfhv_k1wKQnUTUc',
  authDomain: `${FIREBASE_PROJECT}.firebaseapp.com`,
  projectId: FIREBASE_PROJECT,
  databaseURL: `https://${FIREBASE_PROJECT}-default-rtdb.europe-west1.firebasedatabase.app`,
  messagingSenderId: '408519352881',
  storageBucket: `${FIREBASE_PROJECT}.firebasestorage.app`,
};
