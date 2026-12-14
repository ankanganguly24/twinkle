import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  doc,
  getDoc,
  setDoc,
} from "firebase/firestore";
import { profileSchema, type Profile } from "./profile";

const emulate = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "1";
const config = emulate
  ? {
      apiKey: "demo-twinkle",
      projectId: "demo-twinkle",
      authDomain: "demo-twinkle.firebaseapp.com",
      appId: "demo-twinkle",
    }
  : {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };
export const configured = Object.values(config).every(Boolean);
export function auth() {
  if (!configured) throw new Error("Firebase is not configured");
  const existing = getApps().find((app) => app.name === "twinkle");
  if (existing) return getAuth(existing);
  if (emulate && !["localhost", "127.0.0.1"].includes(location.hostname))
    throw Error("Emulators require localhost");
  const app = initializeApp(config, "twinkle");
  const client = getAuth(app);
  if (emulate) {
    connectAuthEmulator(client, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(getFirestore(app), "127.0.0.1", 8080);
  }
  return client;
}
function profileDoc(uid: string) {
  return doc(getFirestore(auth().app), "profiles", uid);
}
export async function readProfile(uid: string) {
  const snapshot = await getDoc(profileDoc(uid));
  return snapshot.exists() ? profileSchema.parse(snapshot.data()) : null;
}
export async function saveProfile(uid: string, profile: Profile) {
  await setDoc(profileDoc(uid), profileSchema.parse(profile));
}
