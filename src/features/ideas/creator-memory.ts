import "server-only";
import { projectStore } from "@/features/projects/project-store";
import { feedbackListSchema, rememberFeedback, type FeedbackInput } from "./creator-memory-schema";
import { filmNowResponseSchema } from "./ideas-schema";
import { IdeaApiError } from "./idea-routes-error";

function memoryRef(uid: string) {
  return projectStore().collection("creatorIdeaMemory").doc(uid);
}

export async function readCreatorMemory(uid: string) {
  return feedbackListSchema.parse((await memoryRef(uid).get()).data()?.items ?? []);
}

export async function saveCreatorFeedback(uid: string, feedback: FeedbackInput) {
  const db = projectStore();
  const ref = memoryRef(uid);
  const at = new Date().toISOString();
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    let title: string;
    if (feedback.kind === "daily") {
      const daily = await tx.get(db.collection("dailyIdeas").doc(uid));
      const result = filmNowResponseSchema.safeParse(daily.data()?.idea);
      if (!result.success || (result.data.feedbackId ?? result.data.nextIdeaAt) !== feedback.id)
        throw new IdeaApiError(404, "This daily idea is no longer available.");
      title = result.data.plan.title;
    } else {
      title = feedback.title;
    }

    const items = rememberFeedback(feedbackListSchema.parse(snapshot.data()?.items ?? []), {
      kind: feedback.kind,
      id: feedback.id,
      title,
      reaction: feedback.reaction,
      ...(feedback.reason && { reason: feedback.reason }),
      at,
    });
    tx.set(ref, { items });
    return items;
  });
}

export async function clearCreatorMemory(uid: string) {
  await memoryRef(uid).delete();
}
