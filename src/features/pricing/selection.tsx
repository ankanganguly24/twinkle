"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { selectionSchema, quote, features } from "./catalog";
const subscribe = () => () => {};
export function Selection() {
  const raw = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem("twinkle.selection"),
    () => null,
  );
  if (!raw)
    return (
      <Link className="underline" href="/pricing">
        See planned pricing
      </Link>
    );
  let data;
  try {
    data = selectionSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
  return (
    <div>
      <p>
        <strong>
          {data.plan} · ₹{quote(data).amount}
        </strong>{" "}
        · Previous estimate
      </p>
      <p>
        {features
          .filter((f) => data.items.includes(f.id))
          .map((f) => f.label)
          .join(", ")}
      </p>
      <Link className="underline" href="/pricing">
        See planned pricing
      </Link>
    </div>
  );
}
