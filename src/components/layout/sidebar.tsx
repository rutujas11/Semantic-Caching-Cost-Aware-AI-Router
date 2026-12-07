"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight, Cpu, Zap, UserRound } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useBackend, useEmbedderInfo, useGeneratorInfo } from "@/hooks/use-models";
import { Logo } from "@/components/common/logo";
import { StatusDot, type StatusTone } from "@/components/common/status-dot";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { ModelRuntimeState } from "@/types";
import { NAV_ITEMS } from "./nav-items";

function toneOf(runtime: ModelRuntimeState): StatusTone {
  if (runtime.status === "ready") return "ok";
  if (runtime.status === "error") return "error";
  if (runtime.status === "downloading" || runtime.status === "loading") return "busy";
  return "idle";
}

function SystemStatus() {
  const embedder = useEmbedderInfo();
  const small = useGeneratorInfo("small");
  const large = useGeneratorInfo("large");
  const backend = useBackend();
  const hardware = useAppStore((s) => s.hardware);
  const busy = useAppStore((s) => s.busy);

  const rows = [
    { label: "Embeddings", name: embedder.spec.label.split(" (")[0], runtime: embedder.runtime },
    { label: "Small", name: small.spec.params, runtime: small.runtime },
    { label: "Large", name: large.spec.params, runtime: large.runtime },
  ];
  const active = large.runtime.status === "ready" ? large : small.runtime.status === "ready" ? small : null;

  return (
    <div className="surface space-y-3 p-3">
      <div className="flex items-center justify-between">
        <p className="eyebrow">AI System</p>
        <span className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
          <StatusDot tone={busy ? "busy" : embedder.runtime.status === "ready" ? "ok" : "idle"} pulse={busy} />
          {busy ? "inferring" : embedder.runtime.status === "ready" ? "online" : "standby"}
        </span>
      </div>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-muted-foreground">
              <StatusDot tone={toneOf(r.runtime)} pulse={r.runtime.status === "downloading" || r.runtime.status === "loading"} />
              {r.label}
            </span>
            <span className="font-mono text-[11px] text-foreground/80">
              {r.runtime.status === "downloading" ? `${Math.round(r.runtime.progress)}%` : r.name}
            </span>
          </div>
        ))}
      </div>
      <div className="h-px bg-white/[0.06]" />
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Zap className="h-3 w-3" /> Acceleration
          </span>
          <span className={cn("font-mono text-[11px]", backend === "webgpu" ? "text-primary" : "text-warning")}>
            {hardware ? (backend === "webgpu" ? "WebGPU" : "WASM · CPU") : "detecting…"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Cpu className="h-3 w-3" /> Active model
          </span>
          <span className="max-w-[110px] truncate font-mono text-[11px] text-foreground/80">
            {active ? active.spec.label.replace(" Instruct", "") : "none loaded"}
          </span>
        </div>
      </div>
    </div>
  );
}

function UserChip({ collapsed }: { collapsed: boolean }) {
  const session = useAppStore((s) => s.session);
  const label = session.uid ? `${session.uid.slice(0, 10)}…` : "connecting…";
  return (
    <div className={cn("flex items-center gap-2.5 rounded-xl px-2 py-2", !collapsed && "border border-white/[0.06] bg-white/[0.02]")}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary/30 to-sky/30 text-primary">
        <UserRound className="h-4 w-4" />
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-xs font-medium">Anonymous engineer</p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {session.mode === "firestore" ? "Firebase" : session.mode === "local" ? "Local" : "…"} · {label}
          </p>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();

  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 264 }}
      transition={{ type: "spring", stiffness: 320, damping: 34 }}
      className="relative hidden shrink-0 flex-col border-r border-white/[0.06] bg-[#05070c]/80 px-3 py-4 backdrop-blur-xl md:flex"
    >
      <div className={cn("mb-6 flex items-center px-1.5", collapsed ? "justify-center" : "justify-between")}>
        <Link href="/dashboard">
          <Logo collapsed={collapsed} />
        </Link>
      </div>

      <nav className="flex flex-col gap-0.5">
        {NAV_ITEMS.map((item) => {
          const active = item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href);
          const link = (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors",
                active ? "text-foreground" : "text-muted-foreground hover:bg-white/[0.03] hover:text-foreground",
                collapsed && "justify-center px-0"
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-lg border border-white/[0.07] bg-white/[0.05]"
                  transition={{ type: "spring", stiffness: 400, damping: 34 }}
                />
              )}
              {active && <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary))]" />}
              <item.icon className={cn("relative h-4 w-4 shrink-0", active && "text-primary")} />
              {!collapsed && <span className="relative">{item.label}</span>}
            </Link>
          );
          return collapsed ? (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>

      <div className="mt-auto space-y-3">
        {!collapsed && <SystemStatus />}
        <UserChip collapsed={collapsed} />
        <button
          onClick={onToggle}
          className="flex h-8 w-full items-center justify-center gap-2 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
        </button>
      </div>
    </motion.aside>
  );
}
