import { initializeApp, getApps } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";
import {
  getAuth,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";

export function getFirebaseConfig() {
  let localCfg = null;
  try {
    const raw = localStorage.getItem("ek_firebase_config");
    if (raw) localCfg = JSON.parse(raw);
  } catch {
    localCfg = null;
  }

  return {
    apiKey: localCfg?.apiKey || import.meta.env.VITE_FIREBASE_API_KEY || "",
    authDomain: localCfg?.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
    projectId: localCfg?.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
    storageBucket: localCfg?.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: localCfg?.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
    appId: localCfg?.appId || import.meta.env.VITE_FIREBASE_APP_ID || "",
    measurementId: localCfg?.measurementId || import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "",
  };
}

export function isFirebaseConfigured() {
  const cfg = getFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);
}

let _analyticsInitialized = false;

function getFirebaseAppInstance() {
  const cfg = getFirebaseConfig();
  if (!cfg.apiKey || !cfg.authDomain || !cfg.projectId) {
    throw new Error("Firebase configuration is not set. Add VITE_FIREBASE_* env vars or configure in Admin Settings.");
  }
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
  if (!_analyticsInitialized && typeof window !== "undefined" && cfg.measurementId) {
    _analyticsInitialized = true;
    isAnalyticsSupported()
      .then((ok) => {
        if (ok) getAnalytics(app);
      })
      .catch(() => {});
  }
  return app;
}

function getFirebaseAuthInstance() {
  return getAuth(getFirebaseAppInstance());
}

export async function firebaseSignInWithEmail(email, password) {
  const auth = getFirebaseAuthInstance();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user.getIdToken();
}

export async function firebaseCreateUserWithEmail(email, password) {
  const auth = getFirebaseAuthInstance();
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  return cred.user.getIdToken();
}

export async function firebaseSignInWithGoogle() {
  const auth = getFirebaseAuthInstance();
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user.getIdToken();
}

export async function firebaseSignOut() {
  try {
    if (getApps().length > 0) {
      await signOut(getAuth(getApps()[0]));
    }
  } catch {
    // ignore signout error if not signed into firebase
  }
}
