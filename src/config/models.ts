import type { Backend, EmbeddingModelSpec, GenerationModelSpec } from "@/types";

// Sizes are the ONNX weight files listed on each Hugging Face repo for the dtype we load.
export const EMBEDDING_MODELS: EmbeddingModelSpec[] = [
  {
    key: "minilm-q8",
    id: "Xenova/all-MiniLM-L6-v2",
    label: "all-MiniLM-L6-v2 (int8)",
    dtype: "q8",
    sizeMB: 23,
    dimensions: 384,
  },
  {
    key: "minilm-fp32",
    id: "sentence-transformers/all-MiniLM-L6-v2",
    label: "all-MiniLM-L6-v2 (official, fp32)",
    dtype: "fp32",
    sizeMB: 90,
    dimensions: 384,
  },
];

export const GENERATION_MODELS: GenerationModelSpec[] = [
  {
    key: "smollm2-135m",
    id: "HuggingFaceTB/SmolLM2-135M-Instruct",
    label: "SmolLM2 135M Instruct",
    params: "135M",
    family: "SmolLM2",
    recommendedTier: "small",
    dtype: { webgpu: "q4f16", wasm: "q8" },
    sizeMB: { webgpu: 118, wasm: 137 },
    description: "Tiny and fast. Good for low-memory devices; answers are short and less reliable.",
  },
  {
    key: "smollm2-360m",
    id: "HuggingFaceTB/SmolLM2-360M-Instruct",
    label: "SmolLM2 360M Instruct",
    params: "360M",
    family: "SmolLM2",
    recommendedTier: "small",
    dtype: { webgpu: "q4f16", wasm: "q8" },
    sizeMB: { webgpu: 273, wasm: 365 },
    description: "Default small model. Quick definitions and simple explanations.",
  },
  {
    key: "qwen2.5-0.5b",
    id: "onnx-community/Qwen2.5-0.5B-Instruct",
    label: "Qwen2.5 0.5B Instruct",
    params: "0.5B",
    family: "Qwen2.5",
    recommendedTier: "small",
    dtype: { webgpu: "q4f16", wasm: "q8" },
    sizeMB: { webgpu: 483, wasm: 512 },
    description: "Alternative small model with stronger instruction following.",
  },
  {
    key: "smollm2-1.7b",
    id: "HuggingFaceTB/SmolLM2-1.7B-Instruct",
    label: "SmolLM2 1.7B Instruct",
    params: "1.7B",
    family: "SmolLM2",
    recommendedTier: "large",
    dtype: { webgpu: "q4f16", wasm: "q4" },
    sizeMB: { webgpu: 1109, wasm: 1412 },
    description: "Default large model for multi-step and architectural questions. WebGPU strongly recommended.",
  },
];

export function getGenerationModel(key: string): GenerationModelSpec {
  const model = GENERATION_MODELS.find((m) => m.key === key);
  if (!model) throw new Error(`Unknown generation model: ${key}`);
  return model;
}

export function getEmbeddingModel(key: string): EmbeddingModelSpec {
  const model = EMBEDDING_MODELS.find((m) => m.key === key);
  if (!model) throw new Error(`Unknown embedding model: ${key}`);
  return model;
}

/** WebGPU q4f16 needs the shader-f16 feature; otherwise use plain q4 weights on WebGPU. */
export function resolveDType(model: GenerationModelSpec, backend: Backend, shaderF16: boolean) {
  const dtype = model.dtype[backend];
  if (backend === "webgpu" && dtype === "q4f16" && !shaderF16) return "q4" as const;
  return dtype;
}
