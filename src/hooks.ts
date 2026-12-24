import { useCallback, useEffect, useRef, useState } from 'react'
import { MLCEngine } from '@mlc-ai/web-llm'
import { findCachedModels, getGpuFeatures } from './lib/models'

export type LoadState =
  | { phase: 'idle' }
  | { phase: 'loading'; id: string; progress: number; text: string }
  | { phase: 'ready'; id: string }
  | { phase: 'error'; message: string }

export function useEngine() {
  const engineRef = useRef<MLCEngine | null>(null)
  const requestRef = useRef(0) // ignores results from cancelled or replaced loads
  const [state, setState] = useState<LoadState>({ phase: 'idle' })
  const [cached, setCached] = useState<Set<string>>(new Set())
  const [gpuFeatures, setGpuFeatures] = useState<Set<string> | null | undefined>(undefined)

  const refreshCache = useCallback(async () => setCached(await findCachedModels()), [])

  useEffect(() => {
    void refreshCache()
    void getGpuFeatures().then(setGpuFeatures)
  }, [refreshCache])

  const load = useCallback(
    async (id: string) => {
      const request = ++requestRef.current
      const current = () => request === requestRef.current
      setState({ phase: 'loading', id, progress: 0, text: 'Starting…' })
      try {
        // Ask the browser not to evict downloaded weights under disk pressure.
        void navigator.storage?.persist?.()
        const engine = (engineRef.current ??= new MLCEngine())
        await engine.unload()
        if (!current()) return
        engine.setInitProgressCallback((r) => {
          if (current()) setState({ phase: 'loading', id, progress: r.progress, text: r.text })
        })
        await engine.reload(id)
        if (current()) setState({ phase: 'ready', id })
      } catch (err) {
        if (current()) setState({ phase: 'error', message: `Failed to load ${id}: ${String(err)}` })
      } finally {
        void refreshCache()
      }
    },
    [refreshCache],
  )

  const unload = useCallback(async () => {
    requestRef.current++
    setState({ phase: 'idle' })
    await engineRef.current?.unload()
    void refreshCache()
  }, [refreshCache])

  return { engineRef, state, cached, gpuFeatures, load, unload, refreshCache }
}
