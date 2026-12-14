import Link from "next/link";
import { globalColors } from "@/lib/colors";
export function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 font-bold tracking-[-.065em] text-[28px] leading-none"
    >
      <svg
        aria-hidden
        width="36"
        height="36"
        viewBox="0 0 40 40"
        fill={globalColors.primary}
      >
        <path d="M19 0h2c2 13 6 17 19 19v2c-13 2-17 6-19 19h-2C17 27 13 23 0 21v-2C13 17 17 13 19 0Z" />
        <path d="m34 0 1.7 4.3L40 6l-4.3 1.7L34 12l-1.7-4.3L28 6l4.3-1.7Z" />
      </svg>
      Twinkle
    </Link>
  );
}
