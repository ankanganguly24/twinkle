import type { Profile } from "../account/profile";
import type { Reference } from "./references";

export type ReelBrief = {
  title: string;
  script: string;
  shots: string[];
  why: string;
  captionLanguage: Profile["language"];
  audience?: string;
  experience?: string;
  reference?: Pick<
    Reference,
    "id" | "title" | "source" | "url" | "date" | "dateLabel" | "takeaway"
  >;
};

export function addCreatorContext(
  brief: Omit<ReelBrief, "captionLanguage" | "audience" | "experience">,
  profile: Profile,
): ReelBrief {
  return {
    ...brief,
    captionLanguage: profile.language,
    audience: profile.audience || undefined,
    experience: profile.experience || undefined,
  };
}
