import { Suspense } from "react";
import { SessionPage } from "@/features/account/session";
import { StudioSkeleton } from "@/features/studio/studio-skeleton";

export default function Page() {
  return <Suspense fallback={<StudioSkeleton />}><SessionPage screen="editor" /></Suspense>;
}
