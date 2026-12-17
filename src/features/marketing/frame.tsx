import Link from "next/link";
import { Brand } from "@/components/brand";
import { ArrowUp } from "lucide-react";
import { MarketingHeader } from "./marketing-header";

const footerGroups = [
  {
    title: "Explore",
    links: [
      ["Home", "/"],
      ["Use Case", "/use-case"],
      ["Pricing", "/pricing"],
      ["Roadmap", "/roadmap"],
      ["Free Tools", "/tools"],
    ],
  },
  {
    title: "Account",
    links: [
      ["Log in", "/login"],
      ["Sign up", "/signup"],
    ],
  },
];

export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="paper" id="page-top">
      <a
        href="#site-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-card focus:p-4"
      >
        Skip to content
      </a>
      <MarketingHeader />
      <main id="site-content">{children}</main>
      <footer className="bg-foreground text-card">
        <div className="wrap pt-12 md:pt-16">
          <div className="grid gap-10 pb-11 md:grid-cols-[1.3fr_1fr] md:pb-14">
            <div>
              <Brand className="w-fit gap-3 text-[clamp(3.3rem,8vw,6.5rem)]" />
              <p className="mt-3 max-w-xs text-card/75">
                A creative studio for Reels and Shorts, built around your
                footage.
              </p>
            </div>
            <nav
              aria-label="Footer navigation"
              className="grid grid-cols-2 gap-6 font-ui text-sm"
            >
              {footerGroups.map(({ title, links }) => (
                <div key={title}>
                  <p className="mb-2 font-semibold">{title}</p>
                  <ul>
                    {links.map(([label, path]) => (
                      <li key={path}>
                        <Link
                          className="inline-flex min-h-9 items-center text-card/75 underline-offset-4 hover:text-card hover:underline"
                          href={path}
                        >
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
          <div className="flex min-h-16 items-center justify-between gap-5 border-t border-card/25 font-ui text-xs">
            <small className="text-xs text-card/75">© Twinkle</small>
            <a
              className="inline-flex min-h-11 items-center gap-2 underline-offset-4 hover:underline"
              href="#page-top"
            >
              Back to top{" "}
              <ArrowUp className="size-4 text-primary" aria-hidden />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
