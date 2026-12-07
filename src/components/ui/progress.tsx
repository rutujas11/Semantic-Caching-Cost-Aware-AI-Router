import { cn } from "@/lib/utils";

export function Progress({ value, className, indeterminate }: { value: number; className?: string; indeterminate?: boolean }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(value)}
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]", className)}
    >
      {indeterminate ? (
        <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,transparent,hsl(var(--primary)/0.7),transparent)] bg-[length:200%_100%]" />
      ) : (
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary transition-[width] duration-300"
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      )}
    </div>
  );
}
