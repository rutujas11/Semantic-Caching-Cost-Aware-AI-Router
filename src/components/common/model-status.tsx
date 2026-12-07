"use client";

import { Download, Loader2, CheckCircle2, AlertTriangle, HardDriveDownload } from "lucide-react";
import type { ModelRuntimeState } from "@/types";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBytes, formatMB } from "@/lib/utils";

export function ModelStatusBadge({ runtime, cached }: { runtime: ModelRuntimeState; cached: boolean }) {
  switch (runtime.status) {
    case "ready":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" /> ready · {runtime.device}
        </Badge>
      );
    case "downloading":
      return (
        <Badge>
          <Loader2 className="h-3 w-3 animate-spin" /> downloading
        </Badge>
      );
    case "loading":
      return (
        <Badge>
          <Loader2 className="h-3 w-3 animate-spin" /> initializing
        </Badge>
      );
    case "error":
      return (
        <Badge variant="destructive">
          <AlertTriangle className="h-3 w-3" /> error
        </Badge>
      );
    default:
      return cached ? (
        <Badge variant="sky">
          <HardDriveDownload className="h-3 w-3" /> on device
        </Badge>
      ) : (
        <Badge variant="secondary">not downloaded</Badge>
      );
  }
}

export function ModelLoadControl({
  runtime,
  cached,
  sizeMB,
  onLoad,
  label = "Download",
}: {
  runtime: ModelRuntimeState;
  cached: boolean;
  sizeMB: number;
  onLoad: () => void;
  label?: string;
}) {
  const busy = runtime.status === "downloading" || runtime.status === "loading";
  return (
    <div className="space-y-2">
      {busy && (
        <div className="space-y-1.5">
          <Progress value={runtime.progress} indeterminate={runtime.status === "loading" || runtime.totalBytes === 0} />
          <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
            <span>{runtime.status === "loading" ? "Compiling model for " + (runtime.device ?? "runtime") : "Fetching weights from Hugging Face"}</span>
            {runtime.totalBytes > 0 && (
              <span>
                {formatBytes(runtime.loadedBytes)} / {formatBytes(runtime.totalBytes)}
              </span>
            )}
          </div>
        </div>
      )}
      {runtime.status === "error" && runtime.error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/5 p-2 text-xs text-destructive">{runtime.error}</p>
      )}
      {runtime.status !== "ready" && !busy && (
        <Button size="sm" variant={cached ? "secondary" : "default"} onClick={onLoad} className="w-full">
          <Download className="h-3.5 w-3.5" />
          {cached ? "Load from device cache" : `${label} · ${formatMB(sizeMB)}`}
        </Button>
      )}
    </div>
  );
}
