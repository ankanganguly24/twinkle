/** CSS resolves these references against the same theme as Tailwind and shadcn. */
export const globalColors = {
  primary: "var(--color-primary)",
  ink: "var(--color-foreground)",
  paper: "var(--color-background)",
  surface: "var(--color-card)",
  line: "var(--color-border)",
  muted: "var(--color-muted-foreground)",
  cream: "var(--color-secondary)",
} as const;
