"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cloud, HardDrive, AlertTriangle, PauseCircle, Sparkles } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useBackend } from "@/hooks/use-models";
import { LogoMark } from "@/components/common/logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "./nav-items";

export function Topbar() {
  const pathname = usePathname();
  const session = useAppStore((s) => s.session);
  const backend = useBackend();
  const hardware = useAppStore((s) => s.hardware);
  const current = [...NAV_ITEMS].reverse().find((i) => (i.href === "/dashboard" ? pathname === i.href : pathname.startsWith(i.href)));

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-background/70 px-4 backdrop-blur-xl md:px-8">
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="md:hidden">
          <LogoMark className="h-7 w-7" />
        </Link>
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <span className="hidden sm:inline">cachewise</span>
          <span className="hidden text-white/20 sm:inline">/</span>
          <span className="text-foreground">{current?.label ?? "Overview"}</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {session.writesPaused && (
          <span className="hidden items-center gap-1.5 rounded-md border border-warning/30 bg-warning/10 px-2 py-1 font-mono text-[11px] text-warning sm:flex">
            <PauseCircle className="h-3 w-3" /> writes paused
          </span>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-muted-foreground">
              {session.status === "error" ? (
                <AlertTriangle className="h-3 w-3 text-destructive" />
              ) : session.mode === "firestore" ? (
                <Cloud className="h-3 w-3 text-primary" />
              ) : (
                <HardDrive className="h-3 w-3 text-sky" />
              )}
              {session.status === "connecting" || session.status === "idle"
                ? "connecting"
                : session.status === "error"
                  ? "storage error"
                  : session.mode === "firestore"
                    ? "firestore"
                    : "local mode"}
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {session.status === "error"
              ? session.error
              : session.mode === "firestore"
                ? "Signed in anonymously. Cache and logs sync to your private Firestore space."
                : session.error ?? "Firebase is not configured, so data is stored in this browser's IndexedDB."}
          </TooltipContent>
        </Tooltip>
        <span className="hidden items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-muted-foreground sm:flex">
          <span className={backend === "webgpu" ? "text-primary" : "text-warning"}>●</span>
          {hardware ? backend : "…"}
        </span>
        <Button asChild size="sm" className="hidden lg:inline-flex">
          <Link href="/dashboard/playground">
            <Sparkles className="h-3.5 w-3.5" /> Ask AI
          </Link>
        </Button>
      </div>
    </header>
  );
}
