import Image from "next/image";
export function Art() {
  return (
    <div className="art" aria-hidden="true">
      <div className="print left-[6%] -rotate-[13deg]">
        <Image
          fill
          src="/hike.jpg"
          alt=""
          sizes="280px"
          className="object-cover"
        />
      </div>
      <div className="print right-[6%] rotate-[13deg]">
        <Image
          fill
          src="/alps.png"
          alt=""
          sizes="280px"
          className="object-cover object-right"
        />
      </div>
      <Image
        src="/phone.png"
        width={1024}
        height={1536}
        sizes="(max-width:768px) 80vw, 460px"
        alt=""
        preload
        className="phone"
      />
      <div className="absolute right-[1%] top-[3%] rotate-12 font-bold text-[clamp(.85rem,1.4vw,1.25rem)] tracking-tight">
        Your footage
        <svg
          width="78"
          height="46"
          viewBox="0 0 78 46"
          fill="none"
          className="-ml-5"
        >
          <path
            d="M68 1C84 36 26 28 38 13C53 -2 49 43 4 37M13 28L3 37L14 44"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
