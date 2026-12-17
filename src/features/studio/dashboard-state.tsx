"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { ReelBrief } from "./reel-brief";

export type DashboardScreen =
  | "home"
  | "editor"
  | "project-drafts"
  | "project-media"
  | "project-archived"
  | "ideas"
  | "plans"
  | "help"
  | "profile";
export type IdeaMode = "spoken" | "quiet" | "existing";
export type LocalDraft = {
  title: string;
  files: { name: string; size: number }[];
  updatedAt: number;
};

export const starterDirections =
  "Open to camera with one helpful squat cue.\nShow one rep from the side.\nCome back to camera and repeat the takeaway.";

type DashboardState = {
  brief: ReelBrief | null;
  prepareBrief: (brief: ReelBrief, mode: IdeaMode) => void;
  updateBrief: (brief: ReelBrief) => void;
  files: File[];
  projectFiles: Record<string, File[]>;
  setProjectFiles: (projectId: string, files: File[]) => void;
  setFiles: (files: File[]) => void;
  draft: LocalDraft | null;
  directions: string;
  setDirections: (value: string) => void;
  ideaMode: IdeaMode;
  setIdeaMode: (mode: IdeaMode) => void;
};

const DashboardContext = createContext<DashboardState | null>(null);

export function DashboardProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [files, setFileState] = useState<File[]>([]);
  const [projectFiles, setProjectFileState] = useState<Record<string, File[]>>({});
  const setProjectFiles = useCallback((projectId: string, clips: File[]) => {
    setProjectFileState((current) => ({ ...current, [projectId]: clips.slice(0, 6) }));
  }, []);
  const [updatedAt, setUpdatedAt] = useState(0);
  const [directions, setDirections] = useState(starterDirections);
  const [ideaMode, setIdeaMode] = useState<IdeaMode>("spoken");
  const [brief, setBrief] = useState<ReelBrief | null>(null);

  const prepareBrief = useCallback((next: ReelBrief, mode: IdeaMode) => {
    setBrief(next);
    setIdeaMode(mode);
    setDirections("");
  }, []);

  const setFiles = useCallback((next: File[]) => {
    setFileState(next.slice(0, 6));
    setUpdatedAt(Date.now());
  }, []);

  const draft = useMemo<LocalDraft | null>(() => {
    if (!files.length) return null;
    const title =
      files.length === 1
        ? files[0].name.replace(/\.[^.]+$/, "") || "Untitled fitness video"
        : `${files.length} fitness clips`;
    return {
      title,
      files: files.map(({ name, size }) => ({ name, size })),
      updatedAt,
    };
  }, [files, updatedAt]);

  const value = useMemo(
    () => ({
      brief,
      prepareBrief,
      updateBrief: setBrief,
      files,
      projectFiles,
      setProjectFiles,
      setFiles,
      draft,
      directions,
      setDirections,
      ideaMode,
      setIdeaMode,
    }),
    [
      brief,
      directions,
      draft,
      files,
      projectFiles,
      setProjectFiles,
      ideaMode,
      prepareBrief,
      setFiles,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const value = useContext(DashboardContext);
  if (!value) throw new Error("useDashboard must be inside DashboardProvider");
  return value;
}
