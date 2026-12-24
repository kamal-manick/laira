import { hasModelInCache, ModelType, prebuiltAppConfig, type ModelRecord } from '@mlc-ai/web-llm'

export const DEFAULT_MAX_TOKENS = 1024

export interface ModelInfo {
  id: string
  vramGB?: number
  contextSize: number
  vision: boolean
  audio: boolean
  lowResource: boolean
  requiredFeatures: string[]
}

function describe(record: ModelRecord): ModelInfo {
  // In web-llm 0.2.89 the Gemma 4 packages accept both image and audio input.
  const gemma4 = record.model_id.startsWith('gemma-4-')
  return {
    id: record.model_id,
    vramGB: record.vram_required_MB ? record.vram_required_MB / 1024 : undefined,
    contextSize: record.overrides?.context_window_size ?? 4096,
    vision: gemma4 || record.model_type === ModelType.VLM,
    audio: gemma4,
    lowResource: !!record.low_resource_required,
    requiredFeatures: record.required_features ?? [],
  }
}

/** Every chat-capable prebuilt model (embedding models are left out). */
export const MODELS: ModelInfo[] = prebuiltAppConfig.model_list
  .filter((m) => m.model_type !== ModelType.embedding)
  .map(describe)

export const findModel = (id: string) => MODELS.find((m) => m.id === id)

export async function findCachedModels(): Promise<Set<string>> {
  const results = await Promise.all(
    MODELS.map(async (m) => {
      try {
        return (await hasModelInCache(m.id)) ? m.id : null
      } catch {
        return null
      }
    }),
  )
  return new Set(results.filter((id): id is string => id !== null))
}

/** GPU features of this machine, or null when WebGPU is unavailable. */
export async function getGpuFeatures(): Promise<Set<string> | null> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu
  const adapter = await gpu?.requestAdapter().catch(() => null)
  return adapter ? new Set(adapter.features) : null
}
