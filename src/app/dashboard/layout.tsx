import { DashboardProvider } from "@/features/studio/dashboard-state";

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <DashboardProvider>{children}</DashboardProvider>;
}
