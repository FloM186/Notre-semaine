import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const env = import.meta.env;

export const useEmulators = env.VITE_USE_EMULATORS === 'true';

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY || (useEmulators ? 'demo-key' : ''),
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || (useEmulators ? 'demo-famille.firebaseapp.com' : ''),
  projectId: env.VITE_FIREBASE_PROJECT_ID || (useEmulators ? 'demo-famille' : ''),
  appId: env.VITE_FIREBASE_APP_ID || (useEmulators ? 'demo-app' : ''),
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
};

export const isConfigured = Boolean(config.apiKey && config.projectId);

const app = initializeApp(isConfigured ? config : { apiKey: 'missing', projectId: 'missing', appId: 'missing' });

// Cache local persistant : l'appli fonctionne hors connexion (magasin sans réseau)
// et se resynchronise toute seule ensuite.
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

export const auth = getAuth(app);
auth.languageCode = 'fr';

export const emulatorHost = env.VITE_EMULATOR_HOST || '127.0.0.1';
export const projectId = config.projectId;

if (useEmulators) {
  const host = emulatorHost;
  connectFirestoreEmulator(db, host, 8080);
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
}
