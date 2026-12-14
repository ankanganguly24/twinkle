"use client";

import Image from "next/image";
import type { PointerEvent } from "react";

export function Art() {
  function moveLayers(event: PointerEvent<HTMLDivElement>) {
    if (
      event.pointerType !== "mouse" ||
      !matchMedia(
        "(min-width: 900px) and (prefers-reduced-motion: no-preference)",
      ).matches
    )
      return;
    const { left, top, width, height } =
      event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty(
      "--art-x",
      `${((event.clientX - left) / width) * 2 - 1}`,
    );
    event.currentTarget.style.setProperty(
      "--art-y",
      `${((event.clientY - top) / height) * 2 - 1}`,
    );
  }

  return (
    <div
      className="art"
      aria-hidden="true"
      onPointerMove={moveLayers}
      onPointerLeave={({ currentTarget }) => {
        currentTarget.style.removeProperty("--art-x");
        currentTarget.style.removeProperty("--art-y");
      }}
    >
      <div className="print print-left">
        <Image
          fill
          src="/fitness.jpg"
          alt=""
          sizes="(max-width: 767px) 38vw, 260px"
          className="object-cover"
        />
      </div>
      <div className="print print-right">
        <Image
          fill
          src="/laces.webp"
          alt=""
          sizes="(max-width: 767px) 38vw, 260px"
          className="object-cover object-right"
        />
      </div>
      <Image
        src="/phone-caption.png"
        width={1024}
        height={1536}
        sizes="(max-width: 767px) 68vw, 480px"
        alt=""
        preload
        className="phone"
      />
      <svg className="art-note" viewBox="0 0 172 82" fill="none" aria-hidden>
        <text
          x="12"
          y="22"
          transform="rotate(7 12 22)"
          fill="currentColor"
          className="font-sans text-[16px] font-bold italic"
        >
          Your footage
        </text>
        <path
          d="M111 34C103 56 63 63 53 50c-5-6 4-12 9-7 11 14-17 26-39 27m9-8-11 8 11 7M12 28c29 0 62 1 90 8"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
