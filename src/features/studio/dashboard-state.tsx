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
  | "help"
  | "profile";
export type IdeaMode = "spoken" | "quiet" | "existing";
export type DailyActivity = {
  currentStreak: number;
  bestStreak: number;
  lastCheckIn: string;
  checkInDates: string[];
};
export type LocalDraft = {
  title: string;
  files: { name: string; size: number }[];
  updatedAt: number;
};

const storageKey = "twinkle.dashboard.activity.v1";
export const starterDirections =
  "Open to camera with one helpful squat cue.\nShow one rep from the side.\nCome back to camera and repeat the takeaway.";

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayDistance(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const start = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const end = Date.UTC(toYear, toMonth - 1, toDay);
  return Math.round((end - start) / 86_400_000);
}

function readActivity(): DailyActivity {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<DailyActivity>;
      if (
        Number.isInteger(parsed.currentStreak) &&
        Number.isInteger(parsed.bestStreak) &&
        typeof parsed.lastCheckIn === "string" &&
        Array.isArray(parsed.checkInDates)
      ) {
        return {
          currentStreak: parsed.currentStreak!,
          bestStreak: parsed.bestStreak!,
          lastCheckIn: parsed.lastCheckIn,
          checkInDates: parsed.checkInDates.filter(
            (value): value is string => typeof value === "string",
          ),
        };
      }
    }
  } catch {
    // Storage may be unavailable; the current page can still track a check-in.
  }
  return {
    currentStreak: 0,
    bestStreak: 0,
    lastCheckIn: "",
    checkInDates: [],
  };
}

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
  activity: DailyActivity | null;
  recordDailyLogin: () => void;
  publishedCount: number;
  markPublished: () => void;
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
  const [activity, setActivity] = useState<DailyActivity | null>(null);
  const [publishedCount, setPublishedCount] = useState(0);

  const prepareBrief = useCallback((next: ReelBrief, mode: IdeaMode) => {
    setBrief(next);
    setIdeaMode(mode);
    setDirections("");
  }, []);

  const setFiles = useCallback((next: File[]) => {
    setFileState(next.slice(0, 6));
    setUpdatedAt(Date.now());
  }, []);

  const recordDailyLogin = useCallback(() => {
    const previous = readActivity();
    const today = localDateKey(new Date());
    if (previous.lastCheckIn === today) {
      setActivity(previous);
      return;
    }
    const distance = previous.lastCheckIn
      ? dayDistance(previous.lastCheckIn, today)
      : 0;
    const currentStreak = distance === 1 ? previous.currentStreak + 1 : 1;
    const next: DailyActivity = {
      currentStreak,
      bestStreak: Math.max(previous.bestStreak, currentStreak),
      lastCheckIn: today,
      checkInDates: [...new Set([...previous.checkInDates, today])].slice(-90),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep this check-in in memory if browser storage is disabled.
    }
    setActivity(next);
  }, []);

  const markPublished = useCallback(
    () => setPublishedCount((count) => count + 1),
    [],
  );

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
      activity,
      recordDailyLogin,
      publishedCount,
      markPublished,
    }),
    [
      activity,
      brief,
      directions,
      draft,
      files,
      projectFiles,
      setProjectFiles,
      ideaMode,
      markPublished,
      prepareBrief,
      publishedCount,
      recordDailyLogin,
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

export function lastSevenDays(activity: DailyActivity | null) {
  const today = new Date();
  const keys = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return {
      key: localDateKey(date),
      label: new Intl.DateTimeFormat("en", { weekday: "short" }).format(date),
    };
  });
  const set = new Set(activity?.checkInDates ?? []);
  return keys.map(({ key, label }) => ({
    key,
    label,
    checkedIn: set.has(key),
    today: key === localDateKey(today),
  }));
}
