import "server-only";
import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, FieldPath } from "firebase-admin/firestore";
import { parseProjectCredentials } from "./project-credentials";

function projectCredential(projectId: string) {
  const serviceAccount = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT;
  if (serviceAccount) return cert(parseProjectCredentials(serviceAccount, projectId));
  if (process.env.VERCEL === "1" && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error("Firebase Admin credentials are missing from the Vercel deployment.");
  }
  return applicationDefault();
}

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
        : { projectId, credential: projectCredential(projectId) },
      name,
    );
  return getFirestore(app);
}

export { FieldPath };
