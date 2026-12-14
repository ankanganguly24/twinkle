import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc } from "firebase/firestore";
import { profileSchema, type Profile } from "./profile";
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
export const configured = Object.values(config).every(Boolean);
export function auth() {
  if (!configured) throw new Error("Firebase is not configured");
  return getAuth(getApps()[0] ?? initializeApp(config));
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
