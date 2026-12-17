import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StudioAction({
  size = "default",
  variant = "default",
  className,
}: {
  size?: "default" | "lg";
  variant?: "default" | "destructive";
  className?: string;
}) {
  return (
    <Button asChild size={size} variant={variant} className={className}>
      <Link href="/signup">
        Try a shot plan <ArrowRight />
      </Link>
    </Button>
  );
}
