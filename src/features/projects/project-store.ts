import "server-only";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldPath } from "firebase-admin/firestore";

export function projectStore() {
  const emulated = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "1";
  const projectId = emulated
    ? "demo-twinkle"
    : process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Project storage is not configured.");
  if (emulated) {
    process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  }
  const name = "twinkle-projects";
  const app =
    getApps().find((entry) => entry.name === name) ??
    initializeApp(
      emulated
        ? { projectId }
        : { projectId, credential: applicationDefault() },
      name,
    );
  return getFirestore(app);
}

export { FieldPath };
