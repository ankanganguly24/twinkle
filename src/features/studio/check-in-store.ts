import "server-only";
import { deleteApp, initializeServerApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  doc,
  getFirestore,
  runTransaction,
} from "firebase/firestore/lite";
import { AccountApiError } from "@/features/account/firebase-api";
import { activitySchema, updateCheckIn } from "./check-ins";

const emulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "1";
const apiKey = emulator
  ? "demo-twinkle"
  : process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const projectId = emulator
  ? "demo-twinkle"
  : process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const emulatedFirestoreApps = new WeakSet<
  ReturnType<typeof initializeServerApp>
>();

export async function recordOwnCheckIn(
  idToken: string,
  uid: string,
  timeZone: string,
) {
  if (!apiKey || !projectId) {
    throw new AccountApiError(503, "Account access is temporarily unavailable.");
  }

  const app = initializeServerApp({ apiKey, projectId }, { authIdToken: idToken });
  try {
    const db = getFirestore(app);
    if (emulator && !emulatedFirestoreApps.has(app)) {
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
      emulatedFirestoreApps.add(app);
    }

    const ref = doc(db, "accounts", uid, "activity", "check-ins");
    return await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      const previous = snapshot.exists()
        ? activitySchema.parse(snapshot.data())
        : null;
      const activity = updateCheckIn(previous, new Date(), timeZone);
      if (activity !== previous) transaction.set(ref, activity);
      return activity;
    });
  } finally {
    await deleteApp(app);
  }
}
