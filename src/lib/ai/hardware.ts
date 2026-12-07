import type { Backend, BackendPreference, HardwareInfo } from "@/types";

interface GPUAdapterLike {
  features: { has(name: string): boolean };
  info?: { vendor?: string; architecture?: string; description?: string };
}

export async function detectHardware(): Promise<HardwareInfo> {
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter(): Promise<GPUAdapterLike | null> };
    deviceMemory?: number;
  };

  let webgpu = false;
  let shaderF16 = false;
  let adapterDescription: string | null = null;
  try {
    const adapter = await nav.gpu?.requestAdapter();
    if (adapter) {
      webgpu = true;
      shaderF16 = adapter.features.has("shader-f16");
      const info = adapter.info;
      adapterDescription = [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(" · ") || null;
    }
  } catch {
    webgpu = false;
  }

  let storageQuotaMB: number | null = null;
  let storageUsageMB: number | null = null;
  try {
    const estimate = await navigator.storage?.estimate();
    if (estimate?.quota) storageQuotaMB = Math.round(estimate.quota / 1e6);
    if (estimate?.usage !== undefined) storageUsageMB = Math.round(estimate.usage / 1e6);
  } catch {
    /* storage estimate is optional */
  }

  return {
    webgpu,
    shaderF16,
    adapterDescription,
    crossOriginIsolated: typeof crossOriginIsolated !== "undefined" ? crossOriginIsolated : false,
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    deviceMemoryGB: nav.deviceMemory ?? null,
    storageQuotaMB,
    storageUsageMB,
    userAgent: navigator.userAgent,
  };
}

export function resolveBackend(preference: BackendPreference, hw: HardwareInfo | null): Backend {
  if (preference === "wasm") return "wasm";
  if (preference === "webgpu") return hw?.webgpu ? "webgpu" : "wasm";
  return hw?.webgpu ? "webgpu" : "wasm";
}
