"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAccountStatus } from "@/features/account/use-account-status";

export function StudioAction({
  size = "default",
  variant = "default",
  className,
}: {
  size?: "default" | "lg";
  variant?: "default" | "destructive";
  className?: string;
}) {
  const status = useAccountStatus();
  return (
    <Button asChild size={size} variant={variant} className={className}>
      <Link href={status === "signed-in" ? "/dashboard" : "/signup"}>
        {status === "signed-in" ? "Open studio" : "Try a shot plan"} <ArrowRight />
      </Link>
    </Button>
  );
}
