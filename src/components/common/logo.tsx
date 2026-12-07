import { cn } from "@/lib/utils";

/** Two offset arcs meeting at a node: a query looping back to a cached answer. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} fill="none" aria-hidden>
      <defs>
        <linearGradient id="cw-g" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4cf0c4" />
          <stop offset="1" stopColor="#7a95ff" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#0b111b" stroke="rgba(255,255,255,0.08)" />
      <path d="M22.5 10.2A8 8 0 1 0 22.5 21.8" stroke="url(#cw-g)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18.6 13.2a3.6 3.6 0 1 0 0 5.6" stroke="#4cf0c4" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      <circle cx="23.2" cy="16" r="2.1" fill="#4cf0c4" />
    </svg>
  );
}

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      {!collapsed && (
        <div className="leading-none">
          <p className="text-[15px] font-semibold tracking-tight">
            CacheWise<span className="text-primary"> AI</span>
          </p>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">inference router</p>
        </div>
      )}
    </div>
  );
}
