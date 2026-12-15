"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, configured } from "./firebase";

export function useAccountStatus() {
  const [status, setStatus] = useState<"loading" | "signed-in" | "signed-out">(
    configured ? "loading" : "signed-out",
  );
  useEffect(() => {
    if (!configured) return;
    return onAuthStateChanged(
      auth(),
      (user) => setStatus(user ? "signed-in" : "signed-out"),
      () => setStatus("signed-out"),
    );
  }, []);
  return status;
}
