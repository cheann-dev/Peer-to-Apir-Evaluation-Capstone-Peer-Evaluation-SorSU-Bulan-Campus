import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, GoogleAuthProvider, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

interface FirebaseConfigShape {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

const cleanEnv = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const env = import.meta.env;
const envApiKey = cleanEnv(env.VITE_FIREBASE_API_KEY);
const envProjectId = cleanEnv(env.VITE_FIREBASE_PROJECT_ID);
const envAppId = cleanEnv(env.VITE_FIREBASE_APP_ID);

const envConfigured = Boolean(
  envApiKey &&
    !envApiKey.includes('=') &&
    envProjectId &&
    envAppId,
);

const bundledConfig = appletConfig as FirebaseConfigShape;
const appletConfigured = Boolean(
  bundledConfig.apiKey &&
    bundledConfig.projectId &&
    bundledConfig.projectId !== 'remixed-project-id' &&
    bundledConfig.appId,
);

// Prefer the provisioned firebase-applet-config.json when present; fall back to valid VITE_FIREBASE_* env vars.
const activeConfig = appletConfigured
  ? {
      apiKey: bundledConfig.apiKey!,
      authDomain: bundledConfig.authDomain,
      projectId: bundledConfig.projectId!,
      storageBucket: bundledConfig.storageBucket,
      messagingSenderId: bundledConfig.messagingSenderId,
      appId: bundledConfig.appId!,
    }
  : envConfigured
    ? {
        apiKey: envApiKey,
        authDomain: cleanEnv(env.VITE_FIREBASE_AUTH_DOMAIN) || undefined,
        projectId: envProjectId,
        storageBucket: cleanEnv(env.VITE_FIREBASE_STORAGE_BUCKET) || undefined,
        messagingSenderId: cleanEnv(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || undefined,
        appId: envAppId,
      }
    : { apiKey: 'unset', projectId: 'unset', appId: 'unset' };

const databaseId = appletConfigured
  ? bundledConfig.firestoreDatabaseId || undefined
  : cleanEnv(env.VITE_FIREBASE_DATABASE_ID) || undefined;

export const firebaseAppConfig = activeConfig;
export const firestoreDatabaseId = databaseId;

/** True when valid Firebase credentials are supplied via firebase-applet-config.json or .env. */
export const firebaseConfigured = appletConfigured || envConfigured;

const app = initializeApp(activeConfig);
export const auth = getAuth(app);
auth.useDeviceLanguage();

if (firebaseConfigured && typeof window !== 'undefined') {
  void setPersistence(auth, browserLocalPersistence).catch(() => undefined);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function getAuthEnvironmentInfo() {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  let isEmbeddedFrame = false;
  if (typeof window !== 'undefined') {
    try {
      isEmbeddedFrame = window.self !== window.top;
    } catch {
      isEmbeddedFrame = true;
    }
  }
  return {
    configured: firebaseConfigured,
    projectId: activeConfig.projectId,
    authDomain: activeConfig.authDomain ?? '',
    origin,
    hostname,
    isEmbeddedFrame,
  };
}

export const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (!firebaseConfigured) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
