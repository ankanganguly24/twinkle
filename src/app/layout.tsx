import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
const manrope = localFont({
  src: "./fonts/manrope.woff2",
  weight: "200 800",
  variable: "--manrope",
  display: "swap",
});
const inter = localFont({
  src: "./fonts/inter.woff2",
  weight: "100 900",
  variable: "--inter",
  display: "swap",
});
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.TWINKLE_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:3000"),
  ),
  title: {
    default: "Twinkle — Your personal AI video director",
    template: "%s · Twinkle",
  },
  description:
    "Find your next story, plan your shots and create Reels and Shorts with your own voice and footage.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={manrope.variable + " " + inter.variable}>
      <body><Toaster>{children}</Toaster></body>
    </html>
  );
}
