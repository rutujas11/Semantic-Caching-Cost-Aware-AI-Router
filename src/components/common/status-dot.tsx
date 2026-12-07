import { cn } from "@/lib/utils";

const TONES = {
  ok: "bg-success",
  busy: "bg-primary",
  warn: "bg-warning",
  error: "bg-destructive",
  idle: "bg-muted-foreground/50",
} as const;

export type StatusTone = keyof typeof TONES;

export function StatusDot({ tone, pulse, className }: { tone: StatusTone; pulse?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex h-2 w-2 shrink-0", className)} aria-hidden>
      {pulse && <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", TONES[tone])} />}
      <span className={cn("relative inline-flex h-2 w-2 rounded-full", TONES[tone])} />
    </span>
  );
}
