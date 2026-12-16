import { deleteApp, FirebaseError, initializeServerApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  runTransaction,
  setLogLevel,
  type Firestore,
} from "firebase/firestore/lite";
import { z } from "zod";
import {
  profileSchema,
  type accountSchema,
  type ProfilePatch,
} from "./profile";

type Account = z.infer<typeof accountSchema>;

// Firestore's RPC warnings can include profile fields from retrying writes.
setLogLevel("silent");

const emulate = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "1";
const identityUrl = emulate
  ? "http://127.0.0.1:9099/identitytoolkit.googleapis.com"
  : "https://identitytoolkit.googleapis.com";
const apiKey = emulate
  ? "demo-twinkle"
  : process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const projectId = emulate
  ? "demo-twinkle"
  : process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const emulatedFirestoreApps = new WeakSet<
  ReturnType<typeof initializeServerApp>
>();

export const credentialsSchema = z.strictObject({
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(1).max(4096),
});

const tokenSchema = z.object({
  idToken: z.string().min(1),
  expiresIn: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().positive()),
});
const identitySchema = z.object({
  users: z.tuple([z.object({ localId: z.string().min(1), email: z.email() })]),
});
const firebaseErrorSchema = z.object({
  error: z.object({ message: z.string() }),
});
const invalidCredentials = new Set([
  "INVALID_LOGIN_CREDENTIALS",
  "INVALID_PASSWORD",
  "EMAIL_NOT_FOUND",
  "USER_DISABLED",
]);
const invalidSession = new Set([
  "INVALID_ID_TOKEN",
  "TOKEN_EXPIRED",
  "USER_DISABLED",
  "USER_NOT_FOUND",
  "PROJECT_NUMBER_MISMATCH",
]);

export class AccountApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function callIdentity(
  action: "signInWithPassword" | "lookup",
  data: Record<string, string | boolean>,
) {
  if (!apiKey) throw new AccountApiError(503, "Account access is temporarily unavailable.");
  const response = await fetch(
    `${identityUrl}/v1/accounts:${action}?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    },
  );
  const body: unknown = await response.json();
  if (response.ok) return body;

  const error = firebaseErrorSchema.safeParse(body);
  const code = error.success ? error.data.error.message.split(" : ", 1)[0] : "";
  if (response.status === 429 || code === "TOO_MANY_ATTEMPTS_TRY_LATER") {
    throw new AccountApiError(429, "Too many attempts. Try again later.");
  }
  if (action === "signInWithPassword" && invalidCredentials.has(code)) {
    throw new AccountApiError(401, "Invalid email or password.");
  }
  if (
    action === "lookup" &&
    (response.status === 401 || invalidSession.has(code))
  ) {
    throw new AccountApiError(401, "Sign in to continue.");
  }
  throw new AccountApiError(502, "Account access is temporarily unavailable.");
}

export async function signInWithPassword(
  credentials: z.infer<typeof credentialsSchema>,
) {
  if (!projectId) throw new AccountApiError(503, "Account access is temporarily unavailable.");
  const body = await callIdentity("signInWithPassword", {
    ...credentials,
    returnSecureToken: true,
  });
  return tokenSchema.parse(body);
}

export async function getIdentity(idToken: string) {
  const {
    users: [identity],
  } = identitySchema.parse(await callIdentity("lookup", { idToken }));
  return { uid: identity.localId, email: identity.email };
}

async function accessOwnAccount(
  idToken: string,
  accessProfile: (db: Firestore, uid: string) => Promise<Account["profile"]>,
): Promise<Account> {
  if (!apiKey || !projectId)
    throw new AccountApiError(503, "Account access is temporarily unavailable.");
  const {
    users: [identity],
  } = identitySchema.parse(await callIdentity("lookup", { idToken }));
  const user = { uid: identity.localId, email: identity.email };
  // The caller's Firebase identity also goes through Firestore's owner rule.
  const app = initializeServerApp(
    { apiKey, projectId },
    { authIdToken: idToken },
  );
  try {
    const auth = getAuth(app);
    if (emulate && !auth.emulatorConfig) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", {
        disableWarnings: true,
      });
    }
    const db = getFirestore(app);
    if (emulate && !emulatedFirestoreApps.has(app)) {
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
      emulatedFirestoreApps.add(app);
    }
    return { user, profile: await accessProfile(db, user.uid) };
  } catch (error) {
    if (
      error instanceof FirebaseError &&
      ["unauthenticated", "permission-denied"].includes(error.code)
    ) {
      throw new AccountApiError(401, "Sign in to continue.");
    }
    throw error;
  } finally {
    await deleteApp(app);
  }
}

export function getOwnAccount(idToken: string): Promise<Account> {
  return accessOwnAccount(idToken, async (db, uid) => {
    const snapshot = await getDoc(doc(db, "profiles", uid));
    return snapshot.exists() ? profileSchema.parse(snapshot.data()) : null;
  });
}

export function updateOwnProfile(
  idToken: string,
  patch: ProfilePatch,
): Promise<Account> {
  return accessOwnAccount(idToken, (db, uid) => {
    const ref = doc(db, "profiles", uid);
    return runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) {
        throw new AccountApiError(
          404,
          "Complete onboarding to create a profile.",
        );
      }
      const profile = profileSchema.parse({ ...snapshot.data(), ...patch });
      transaction.update(ref, patch);
      return profile;
    });
  });
}
