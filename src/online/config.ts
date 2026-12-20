import type { FirebaseOptions } from 'firebase/app';

/**
 * Firebase project shared with the Thousand app (thousand-78171, Spark plan, free).
 * The web config is public by design; access is protected by the database rules
 * (see database.rules.json, path "jass/…").
 * Leave apiKey empty to fall back to the config served by the Thousand hosting site.
 */
export const FIREBASE_PROJECT = 'thousand-78171';
export const FIREBASE_WEB_CONFIG: FirebaseOptions = {
  apiKey: '',
  authDomain: `${FIREBASE_PROJECT}.firebaseapp.com`,
  projectId: FIREBASE_PROJECT,
  databaseURL: `https://${FIREBASE_PROJECT}-default-rtdb.europe-west1.firebasedatabase.app`,
  appId: '',
};
