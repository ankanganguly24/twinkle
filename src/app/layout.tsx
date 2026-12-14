import type { Metadata } from "next";
import { Manrope, Inter } from "next/font/google";
import "./globals.css";
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--manrope",
  display: "swap",
});
const inter = Inter({
  subsets: ["latin"],
  variable: "--inter",
  display: "swap",
});
export const metadata: Metadata = {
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
      <body>{children}</body>
    </html>
  );
}
