import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      className={cn("size-[1.18em] shrink-0", className)}
    >
      <path className="fill-primary" d="M2 2h25l11 11v25H13L2 27Z" />
      <path
        className="fill-foreground"
        d="M19.5 7c1.8 8 4.5 10.7 12.5 12.5-8 1.8-10.7 4.5-12.5 12.5C17.7 24 15 21.3 7 19.5 15 17.7 17.7 15 19.5 7Z"
      />
      <path
        className="fill-foreground"
        d="m30 6 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"
      />
    </svg>
  );
}

export function Brand({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 text-[28px] leading-none font-extrabold tracking-[-.075em]",
        className,
      )}
    >
      <BrandMark />
      Twinkle
    </Link>
  );
}
