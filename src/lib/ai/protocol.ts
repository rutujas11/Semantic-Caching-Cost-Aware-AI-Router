import type { Backend, ModelDType } from "@/types";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type WorkerRequest =
  | { type: "load"; requestId: string; target: string; task: "feature-extraction" | "text-generation"; modelId: string; dtype: ModelDType; device: Backend }
  | { type: "embed"; requestId: string; target: string; texts: string[] }
  | { type: "generate"; requestId: string; target: string; messages: ChatMessage[]; maxNewTokens: number }
  | { type: "interrupt" }
  | { type: "unload"; requestId: string; target: string }
  | { type: "cache-status"; requestId: string; modelIds: string[] };

export type ErrorKind = "oom" | "network" | "unsupported" | "interrupted" | "unknown";

export type WorkerResponse =
  | { type: "progress"; target: string; loaded: number; total: number; progress: number; phase: "downloading" | "loading" }
  | { type: "loaded"; requestId: string; target: string; device: Backend; dtype: ModelDType; loadMs: number }
  | { type: "embedded"; requestId: string; vectors: number[][]; latencyMs: number; device: Backend }
  | { type: "token"; requestId: string; text: string }
  | {
      type: "generated";
      requestId: string;
      text: string;
      inputTokens: number;
      outputTokens: number;
      latencyMs: number;
      firstTokenMs: number | null;
      interrupted: boolean;
      device: Backend;
      modelId: string;
    }
  | { type: "unloaded"; requestId: string }
  | { type: "cache-status"; requestId: string; cached: Record<string, boolean> }
  | { type: "error"; requestId?: string; target?: string; kind: ErrorKind; message: string };

export function classifyError(message: string): ErrorKind {
  const m = message.toLowerCase();
  if (/out of memory|oom|allocation failed|memory access out of bounds|cannot allocate|insufficient memory|bad_alloc/.test(m)) return "oom";
  if (/failed to fetch|networkerror|network error|load failed|err_internet|http 4|http 5|could not locate file/.test(m)) return "network";
  if (/webgpu|adapter|gpu device|not supported|unsupported/.test(m)) return "unsupported";
  return "unknown";
}
