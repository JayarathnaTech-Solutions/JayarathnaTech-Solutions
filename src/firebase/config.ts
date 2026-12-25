import { getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { currentSlot } from '../lib/accountSlots'

// No Firebase Storage: Spark plan doesn't support it (Google requires Blaze
// billing to enable Cloud Storage on any project created after Oct 2024).
// File uploads (e.g. project cover images) go through Cloudinary instead —
// see PLAN.md.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

const useEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'

// Each person signed in on this browser has their own named app, so the SDK
// keeps their sign-ins apart. The empty slot is the default app, which keeps
// sign-ins made before there were slots.
const appFor = (slot: string) => {
  const name = slot || '[DEFAULT]'
  const existing = getApps().find((candidate) => candidate.name === name)
  if (existing) return existing

  const created = slot ? initializeApp(firebaseConfig, slot) : initializeApp(firebaseConfig)
  if (useEmulators) {
    connectAuthEmulator(getAuth(created), 'http://127.0.0.1:9099', { disableWarnings: true })
  }
  return created
}

export const authFor = (slot: string) => getAuth(appFor(slot))

// Read once: another tab may switch, but this page keeps the app it started.
export const loadedSlot = currentSlot()
export const app = appFor(loadedSlot)
export const auth = getAuth(app)
export const db = getFirestore(app)

if (useEmulators) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
