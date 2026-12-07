import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  className?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, className, action }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-white/[0.08] px-6 py-12 text-center",
        className
      )}
    >
      <div className="bg-dots mask-radial pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <p className="relative text-sm font-medium">{title}</p>
      <p className="relative max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>
      {action && <div className="relative mt-2">{action}</div>}
    </div>
  );
}
