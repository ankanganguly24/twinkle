import { z } from "zod";

const serviceAccountSchema = z.object({
  type: z.literal("service_account"),
  project_id: z.string().min(1),
  client_email: z.email(),
  private_key: z.string().min(1),
});

export function parseProjectCredentials(value: string, projectId: string) {
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    throw new Error("Firebase Admin credentials must be valid JSON.");
  }

  const result = serviceAccountSchema.safeParse(data);
  if (!result.success || result.data.project_id !== projectId) {
    throw new Error("Firebase Admin credentials must belong to the configured project.");
  }

  return {
    projectId,
    clientEmail: result.data.client_email,
    privateKey: result.data.private_key,
  };
}
